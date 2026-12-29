package gamenet

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"runtime/debug"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"streetchampion/internal/match"
	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
)

const (
	sendQueue     = 64 // messages, about a second of snapshots
	writeTimeout  = 5 * time.Second
	idleTimeout   = 10 * time.Second // clients ping every second, so silence means a dead peer
	maxViolations = 10               // invalid messages before the connection is closed
)

// Application close codes.
const (
	StatusReplaced   websocket.StatusCode = 4001
	StatusPrediction websocket.StatusCode = 4002
)

type closeRequest struct {
	code websocket.StatusCode
	text string
}

// conn is one client connection. The reader goroutine runs read, the writer goroutine runs
// write; any goroutine may call Send and Close, which never block.
type conn struct {
	ws      *websocket.Conn
	log     *slog.Logger
	metrics *metrics.Metrics
	out     chan *proto.Buf
	closing chan closeRequest
	cancel  context.CancelFunc // disconnects at once
	gone    atomic.Bool        // no longer accepts messages
	ending  atomic.Bool        // the writer has been asked to close the connection
	heard   atomic.Int64       // Unix nanoseconds of the last message

	// Owned by the reader.
	limiter    rateLimiter
	violations int
	msg        proto.ClientMessage
	buf        [proto.MaxMessageSize]byte
}

var _ room.Client = (*conn)(nil)

// Send implements room.Client.
func (c *conn) Send(b *proto.Buf) bool {
	if c.gone.Load() {
		b.Release()
		return false
	}
	select {
	case c.out <- b:
		return true
	default:
	}
	b.Release()
	c.metrics.Dropped[metrics.DropQueueFull].Add(1)
	if !c.gone.Swap(true) {
		c.log.Warn("disconnecting slow client: send queue full")
	}
	c.cancel()
	return false
}

// Close implements room.Client.
func (c *conn) Close(reason room.CloseReason) {
	req := closeRequest{websocket.StatusNormalClosure, "match over"}
	switch reason {
	case room.CloseShutdown:
		req = closeRequest{websocket.StatusGoingAway, "server is shutting down"}
	case room.CloseReplaced:
		req = closeRequest{StatusReplaced, "connected from elsewhere"}
	case room.ClosePrediction:
		req = closeRequest{StatusPrediction, "too many missing inputs"}
	case room.CloseInternal:
		req = closeRequest{websocket.StatusInternalError, "internal error"}
	}
	c.closeWith(req)
}

func (c *conn) closeWith(req closeRequest) {
	c.ending.Store(true)
	select {
	case c.closing <- req:
	default: // already closing
	}
}

// recoverPanic keeps a panic in one connection from ending the process.
func (c *conn) recoverPanic(where string) {
	if v := recover(); v != nil {
		c.metrics.Panics.Add(1)
		c.log.Error("panic in connection", "where", where, "panic", fmt.Sprint(v), "stack", string(debug.Stack()))
		c.cancel()
	}
}

// write is the writer goroutine: the only one that writes messages after the handshake.
func (c *conn) write(ctx context.Context) {
	defer func() {
		c.gone.Store(true)
		c.cancel()
		for {
			select {
			case b := <-c.out:
				b.Release()
			default:
				return
			}
		}
	}()
	defer c.recoverPanic("writer")
	idle := time.NewTicker(idleTimeout / 4)
	defer idle.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case b := <-c.out:
			if !c.writeOne(ctx, b) {
				return
			}
		case req := <-c.closing:
			for len(c.out) > 0 {
				if !c.writeOne(ctx, <-c.out) {
					return
				}
			}
			_ = c.ws.Close(req.code, req.text) // waits at most 5 s for the peer to agree
			return
		case now := <-idle.C:
			if quiet := now.Sub(time.Unix(0, c.heard.Load())); quiet > idleTimeout {
				c.log.Info("disconnecting silent client", "quiet", quiet.Round(time.Second))
				return
			}
		}
	}
}

func (c *conn) writeOne(ctx context.Context, b *proto.Buf) bool {
	defer b.Release()
	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()
	if err := c.ws.Write(ctx, websocket.MessageBinary, b.B); err != nil {
		c.log.Debug("write failed", "err", err)
		return false
	}
	return true
}

// read is the reader loop. It returns when the connection ends.
func (c *conn) read(ctx context.Context, s *match.Session) {
	defer c.recoverPanic("reader")
	for {
		typ, data, err := c.readMessage(ctx)
		if err != nil {
			c.log.Debug("read ended", "err", err)
			if errors.Is(err, errTooBig) {
				c.closeWith(closeRequest{websocket.StatusMessageTooBig, "message too big"})
			}
			return
		}
		now := time.Now()
		c.heard.Store(now.UnixNano())
		if !c.limiter.allow(now) {
			c.metrics.Dropped[metrics.DropRateLimit].Add(1)
			if c.limiter.abusive() {
				c.log.Warn("disconnecting client: message rate limit")
				c.closeWith(closeRequest{websocket.StatusPolicyViolation, "message rate limit exceeded"})
				return
			}
			continue
		}
		err = proto.ErrMalformed
		if typ == websocket.MessageBinary {
			err = proto.DecodeClient(data, &c.msg)
		}
		if err != nil {
			if c.violation(err) {
				return
			}
			continue
		}
		c.dispatch(s)
	}
}

var errTooBig = errors.New("message exceeds the size limit")

// readMessage reads into the connection's own buffer; the result is valid until the next call.
func (c *conn) readMessage(ctx context.Context) (websocket.MessageType, []byte, error) {
	typ, r, err := c.ws.Reader(ctx)
	if err != nil {
		return 0, nil, err
	}
	n := 0
	for {
		// The library's limit lets one extra byte through, so check the size here as well.
		if n == len(c.buf) {
			var extra [1]byte
			if m, err := r.Read(extra[:]); m > 0 || !errors.Is(err, io.EOF) {
				return 0, nil, errTooBig
			}
			return typ, c.buf[:n], nil
		}
		m, err := r.Read(c.buf[n:])
		n += m
		if errors.Is(err, io.EOF) {
			return typ, c.buf[:n], nil
		}
		if err != nil {
			return 0, nil, err
		}
	}
}

// violation answers an invalid message. It reports whether the connection must end.
func (c *conn) violation(err error) bool {
	c.metrics.Dropped[metrics.DropInvalid].Add(1)
	c.violations++
	b := proto.GetBuf()
	b.B = proto.AppendError(b.B, proto.CodeFor(err), err.Error())
	c.Send(b)
	if c.violations < maxViolations {
		return false
	}
	c.log.Warn("disconnecting client: too many invalid messages", "last_err", err)
	c.closeWith(closeRequest{websocket.StatusPolicyViolation, "too many invalid messages"})
	return true
}

func (c *conn) dispatch(s *match.Session) {
	r, slot := s.Room()
	if c.msg.Type == proto.TypePing {
		frame := uint32(0)
		if r != nil {
			frame = r.Current()
		}
		b := proto.GetBuf()
		b.B = proto.AppendPong(b.B, c.msg.Seq, c.msg.Time, frame)
		c.Send(b)
		return
	}
	if r == nil {
		c.metrics.Dropped[metrics.DropNoRoom].Add(1)
		return
	}
	ok := true
	switch c.msg.Type {
	case proto.TypeInput:
		ok = r.PostInput(slot, c, c.msg.Frame, c.msg.Input)
	case proto.TypeChecksumReport:
		ok = r.PostReport(slot, c, c.msg.Frame, c.msg.Sums[:c.msg.Count])
	}
	if !ok {
		c.metrics.Dropped[metrics.DropRoomBusy].Add(1)
	}
}
