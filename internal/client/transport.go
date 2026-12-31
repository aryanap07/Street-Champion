package client

import (
	"container/heap"
	"context"
	"errors"
	"math/rand/v2"
	"net/http"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"streetchampion/internal/proto"
)

// Transport carries binary messages. One goroutine reads and one writes.
type Transport interface {
	Read(ctx context.Context) ([]byte, error)
	Write(ctx context.Context, b []byte) error
}

type wsTransport struct{ ws *websocket.Conn }

func (t wsTransport) Read(ctx context.Context) ([]byte, error) {
	typ, b, err := t.ws.Read(ctx)
	if err == nil && typ != websocket.MessageBinary {
		err = errors.New("client: unexpected text message")
	}
	return b, err
}

func (t wsTransport) Write(ctx context.Context, b []byte) error {
	return t.ws.Write(ctx, websocket.MessageBinary, b)
}

func dial(ctx context.Context, cfg *Config) (*websocket.Conn, error) {
	h := cfg.Header.Clone()
	if h == nil {
		h = http.Header{}
	}
	if cfg.Origin != "" {
		h.Set("Origin", cfg.Origin)
	}
	ws, _, err := websocket.Dial(ctx, cfg.URL, &websocket.DialOptions{HTTPClient: cfg.HTTPClient, HTTPHeader: h})
	if err != nil {
		return nil, err
	}
	ws.SetReadLimit(proto.MaxMessageSize)
	return ws, nil
}

// Link describes one direction of a bad network.
type Link struct {
	Delay   time.Duration // one way
	Jitter  time.Duration // uniform, added to Delay independently per message
	Loss    float64       // probability that a message disappears
	Reorder float64       // probability that a message is held back by a further 40 ms
}

const reorderHold = 40 * time.Millisecond

// ImpairStats counts what an impaired transport did to messages, both directions together.
type ImpairStats struct {
	Messages, Dropped, Reordered atomic.Uint64
}

// Impair puts a simulated bad network between a client and its connection. TCP itself never
// loses or reorders messages, so both are injected here, on whole application messages.
//
// Only the per-frame stream is lossy. Control messages (match start and end, and full states
// that answer an event) are delayed and reordered but not dropped: they are sent once, on
// the premise of a reliable transport.
func Impair(ctx context.Context, inner Transport, up, down Link, seed uint64, stats *ImpairStats) Transport {
	t := &impaired{
		up:   newPipe(up, seed, stats),
		down: newPipe(down, seed+1, stats),
		errs: make(chan error, 1),
	}
	go t.up.run(ctx, func(b []byte) bool { return inner.Write(ctx, b) == nil })
	go t.down.run(ctx, func(b []byte) bool {
		select {
		case t.down.out <- b:
			return true
		case <-ctx.Done():
			return false
		}
	})
	go func() {
		for {
			b, err := inner.Read(ctx)
			if err != nil {
				// Let messages still in flight arrive before reporting the end.
				select {
				case <-time.After(down.Delay + down.Jitter + reorderHold):
				case <-ctx.Done():
				}
				t.errs <- err
				return
			}
			t.down.send(ctx, b)
		}
	}()
	return t
}

type impaired struct {
	up, down *pipe
	errs     chan error
}

func (t *impaired) Read(ctx context.Context) ([]byte, error) {
	select {
	case b := <-t.down.out:
		return b, nil
	default:
	}
	select {
	case b := <-t.down.out:
		return b, nil
	case err := <-t.errs:
		return nil, err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func (t *impaired) Write(ctx context.Context, b []byte) error {
	t.up.send(ctx, append([]byte(nil), b...))
	return ctx.Err()
}

type flight struct {
	at   time.Time
	seq  uint64
	data []byte
}

type flights []flight

func (f flights) Len() int { return len(f) }
func (f flights) Less(i, j int) bool {
	return f[i].at.Before(f[j].at) || f[i].at.Equal(f[j].at) && f[i].seq < f[j].seq
}
func (f flights) Swap(i, j int) { f[i], f[j] = f[j], f[i] }
func (f *flights) Push(x any)   { *f = append(*f, x.(flight)) }
func (f *flights) Pop() any {
	old := *f
	x := old[len(old)-1]
	*f = old[:len(old)-1]
	return x
}

// pipe delays, drops and reorders messages in one direction.
type pipe struct {
	link  Link
	rng   *rand.Rand // used by send only
	stats *ImpairStats
	in    chan flight
	out   chan []byte
	seq   uint64
	last  time.Time // latest scheduled delivery
}

func newPipe(l Link, seed uint64, stats *ImpairStats) *pipe {
	return &pipe{link: l, rng: rand.New(rand.NewPCG(seed, 0x9e3779b97f4a7c15)), stats: stats,
		in: make(chan flight, 256), out: make(chan []byte, 256)}
}

func lossy(b []byte) bool {
	if len(b) < 3 {
		return true
	}
	switch b[1] {
	case proto.TypeMatchStart, proto.TypeMatchEnd, proto.TypeError, proto.TypeNotice, proto.TypeLobby:
		return false
	case proto.TypeFullState:
		return b[2] == proto.FullPeriodic
	}
	return true
}

func (p *pipe) send(ctx context.Context, b []byte) {
	p.stats.Messages.Add(1)
	drop, hold := p.rng.Float64() < p.link.Loss, p.rng.Float64() < p.link.Reorder
	at := time.Now().Add(p.link.Delay + time.Duration(p.rng.Float64()*float64(p.link.Jitter)))
	if drop && lossy(b) {
		p.stats.Dropped.Add(1)
		return
	}
	switch {
	case len(b) > 1 && b[1] == proto.TypeLobby: // the last one counts, so they stay in order
		if at.Before(p.last) {
			at = p.last
		}
	case hold:
		at = at.Add(reorderHold)
	}
	if at.Before(p.last) {
		p.stats.Reordered.Add(1)
	} else {
		p.last = at
	}
	p.seq++
	select {
	case p.in <- flight{at, p.seq, b}:
	case <-ctx.Done():
	}
}

func (p *pipe) run(ctx context.Context, deliver func([]byte) bool) {
	var queue flights
	timer := time.NewTimer(time.Hour)
	defer timer.Stop()
	for {
		wait := time.Hour
		if len(queue) > 0 {
			wait = time.Until(queue[0].at)
		}
		if wait <= 0 {
			if !deliver(heap.Pop(&queue).(flight).data) {
				return
			}
			continue
		}
		timer.Reset(wait)
		select {
		case f := <-p.in:
			heap.Push(&queue, f)
		case <-timer.C:
		case <-ctx.Done():
			return
		}
	}
}
