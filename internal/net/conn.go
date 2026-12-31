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
	manager *match.Manager
	named   bool         // the client knows the Names message; set before it joins
	gone    atomic.Bool  // no longer accepts messages
	ending  atomic.Bool  // the writer has been asked to close the connection
	heard   atomic.Int64 // Unix nanoseconds of the last message
	slow    *time.Timer  // disconnects if a write takes too long; owned by the writer

	// Owned by the reader.
	quit       bool // the player has said goodbye and will not come back
	limiter    rateLimiter
	violations int
	msg        proto.ClientMessage
	buf        [proto.MaxMessageSize]byte
}

var _ room.Client = (*conn)(nil)

// Send implements room.Client.
func (c *conn) Send(b *proto.Buf) bool {
	if !c.named && len(b.B) > 1 && b.B[1] == proto.TypeNames {
		b.Release()
		return true
	}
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
	c.slow = time.AfterFunc(writeTimeout, c.cancel)
	c.slow.Stop() // until there is something to write
	defer c.slow.Stop()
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
			if !c.writeOne(b) {
				return
			}
		case req := <-c.closing:
			for len(c.out) > 0 {
				if !c.writeOne(<-c.out) {
					return
				}
			}
			c.slow.Stop()                      // Close has time limits of its own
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

// writeOne does not hand the library a context that can end, because it would then set up and take
// down a hook for every message. The connection is closed from outside instead: see closeWhenDone.
func (c *conn) writeOne(b *proto.Buf) bool {
	defer b.Release()
	c.slow.Reset(writeTimeout)
	defer c.slow.Stop()
	if err := c.ws.Write(context.Background(), websocket.MessageBinary, b.B); err != nil {
		c.log.Debug("write failed", "err", err)
		return false
	}
	return true
}

// closeWhenDone closes the connection once ctx ends, which makes a pending read or write return.
func (c *conn) closeWhenDone(ctx context.Context) (stop func() bool) {
	return context.AfterFunc(ctx, func() { _ = c.ws.CloseNow() })
}

// goodbye is the reason with which a client closes its connection when the player leaves for good.
// Without it, as when a line breaks or a page is reloaded, the player is expected back.
const goodbye = "bye"

// read is the reader loop. It returns when the connection ends, for which see closeWhenDone.
func (c *conn) read(s *match.Session) {
	defer c.recoverPanic("reader")
	for {
		typ, data, err := c.readMessage(context.Background())
		if err != nil {
			c.log.Debug("read ended", "err", err)
			var closed websocket.CloseError
			c.quit = errors.As(err, &closed) && closed.Code == websocket.StatusNormalClosure && closed.Reason == goodbye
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
		if r == nil {
			c.manager.Present(s)
		}
		return
	}
	if c.msg.Type == proto.TypeBegin {
		c.manager.Begin(s) // a second press, when the match has begun, does nothing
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
