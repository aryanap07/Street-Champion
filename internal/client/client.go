// Package client is the reference client: it keeps a copy of the match by simulating the
// inputs that snapshots echo, checks its checksums against the server's, reports them, and
// sends inputs aimed at the right frame.
package client

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/coder/websocket"

	"streetchampion/internal/proto"
	"streetchampion/internal/sim"
)

// Config describes one client.
type Config struct {
	URL        string
	Character  string // to join the queue
	Token      string // to reattach instead
	Room       string // to wait in this private room instead of the queue
	Players    int    // in a room: its host starts the match when so many are there
	Origin     string
	Header     http.Header
	HTTPClient *http.Client

	// Input chooses the player's input. Nil uses NewBot.
	Input func(s *sim.State, slot int, frame uint32) sim.Input
	// Wrap may replace the transport after the handshake, for example with Impair.
	Wrap func(ctx context.Context, t Transport) Transport
	// OnFrame observes every frame the client simulates, with its own checksum.
	OnFrame func(frame uint32, checksum uint64)
	// Tamper may change the local state after a frame, to provoke a desync in tests.
	Tamper func(frame uint32, s *sim.State)
	// OnWelcome receives the handshake reply.
	OnWelcome func(proto.Welcome)

	// ReportEvery is the number of frames between checksum reports, and ReportSpan how many
	// frames each covers. Over TCP nothing is lost and they can be equal, the default.
	ReportEvery, ReportSpan int
	// StopAfter ends the session once this many frames are simulated. 0 plays to the end.
	StopAfter uint32
}

// Result summarises a session.
type Result struct {
	PlayerID    string
	Slot        int
	Frames      uint32 // the local state's frame count at the end
	Compared    uint64 // frames whose local checksum was compared with the server's
	Mismatches  uint64
	Resyncs     int    // full states adopted because of a desync
	Gaps        uint32 // frames never simulated because their inputs never arrived
	Predicted   uint64 // own frames the server had to predict
	Ended       bool   // a MatchEnd arrived
	EndReason   uint8
	MatchResult uint8
	EndChecksum uint64 // server's final checksum, compared with the local one
	RTT         time.Duration
	ServerError string        // text of the last Error message
	MaxStall    time.Duration // longest time between two snapshots
}

const (
	historySize = 1024 // frames of inputs and checksums kept, a power of two
	gapPatience = 30   // frames to wait for a missing input before adopting a full state
)

type record struct {
	frame     uint32
	hasInput  bool
	hasSum    bool // server checksum known
	simulated bool
	in        sim.FrameInputs
	sum       uint64 // server's
	local     uint64
}

type session struct {
	cfg    *Config
	t      Transport
	res    Result
	clock  clock
	delay  int
	start  time.Time
	buf    []byte
	hist   [historySize]record
	have   bool // state is valid
	state  sim.State
	first  uint32 // oldest frame that may be reported
	next   int64  // next input frame to send
	pings  uint32
	lastAt time.Time
	ended  bool
	endAt  uint32
	begin  bool // this is the host, and everybody is there
}

// Run connects, plays, and returns when the match is over, StopAfter is reached, ctx ends or
// the connection fails. The result is valid in every case.
func Run(ctx context.Context, cfg Config) (Result, error) {
	if cfg.ReportEvery <= 0 {
		cfg.ReportEvery = 8
	}
	if cfg.ReportSpan < cfg.ReportEvery {
		cfg.ReportSpan = cfg.ReportEvery
	}
	if cfg.ReportSpan > proto.MaxReport {
		return Result{}, fmt.Errorf("client: a report covers at most %d frames", proto.MaxReport)
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	dialCtx, dialCancel := context.WithTimeout(ctx, 10*time.Second)
	defer dialCancel()
	ws, err := dial(dialCtx, &cfg)
	if err != nil {
		return Result{}, err
	}
	defer func() { _ = ws.CloseNow() }()
	welcome, err := hello(dialCtx, ws, &cfg)
	if err != nil {
		return Result{}, err
	}
	if cfg.OnWelcome != nil {
		cfg.OnWelcome(welcome)
	}
	if cfg.Input == nil {
		cfg.Input = NewBot(welcome.PlayerID)
	}
	s := &session{cfg: &cfg, t: wsTransport{ws}, start: time.Now(), delay: welcome.InputDelay, buf: make([]byte, 0, 512)}
	s.res.PlayerID = welcome.PlayerID
	s.clock.tick = time.Duration(welcome.TickIntervalNS)
	if s.clock.tick <= 0 {
		return s.res, errors.New("client: bad tick interval")
	}
	if cfg.Wrap != nil {
		s.t = cfg.Wrap(ctx, s.t)
	}
	err = s.loop(ctx)
	s.res.Frames = s.state.Frame
	s.res.RTT = s.clock.rtt.value()
	if err == nil {
		// Read until the server confirms, so nothing queued is lost. "bye" would give up the match.
		why := "bye"
		if !s.ended {
			why = "back later"
		}
		_ = ws.Close(websocket.StatusNormalClosure, why)
	}
	return s.res, err
}

func hello(ctx context.Context, ws *websocket.Conn, cfg *Config) (w proto.Welcome, err error) {
	b, err := json.Marshal(proto.Hello{Type: proto.HelloType, ProtocolVersion: int(proto.Version), Character: cfg.Character, Token: cfg.Token, Room: cfg.Room, Lobby: cfg.Room != ""})
	if err != nil {
		return w, err
	}
	if err := ws.Write(ctx, websocket.MessageText, b); err != nil {
		return w, err
	}
	_, b, err = ws.Read(ctx)
	if err != nil {
		return w, err
	}
	var e proto.HandshakeError
	if err := json.Unmarshal(b, &e); err != nil {
		return w, err
	}
	switch e.Type {
	case proto.ErrorType:
		return w, &e
	case proto.WelcomeType:
		return w, json.Unmarshal(b, &w)
	}
	return w, fmt.Errorf("client: unexpected handshake reply %q", e.Type)
}

func (s *session) loop(ctx context.Context) error {
	incoming := make(chan []byte, 64)
	readErr := make(chan error, 1)
	go func() {
		for {
			b, err := s.t.Read(ctx)
			if err != nil {
				readErr <- err
				close(incoming)
				return
			}
			select {
			case incoming <- b:
			case <-ctx.Done():
				readErr <- ctx.Err()
				close(incoming)
				return
			}
		}
	}()
	ticker := time.NewTicker(s.clock.tick)
	defer ticker.Stop()
	var giveUp <-chan time.Time // set once nothing can be sent any more
	var msg proto.ServerMessage
	for {
		select {
		case b, ok := <-incoming:
			if !ok {
				return <-readErr
			}
			if err := proto.DecodeServer(b, &msg); err != nil {
				return fmt.Errorf("client: bad message from server: %w", err)
			}
			if err := s.handle(ctx, &msg, time.Now()); err != nil {
				return err
			}
			if s.done() {
				if err := s.farewell(ctx); err != nil || s.cfg.Wrap != nil {
					return err
				}
				s.settle(ctx, incoming)
				return nil
			}
		case <-ticker.C:
			if err := s.tick(ctx, time.Now()); err != nil {
				// The server has closed the connection. Its goodbye may still be unread, and reading
				// ends with an error of its own if there is none.
				ticker.Stop()
				giveUp = time.After(2 * time.Second)
			}
		case <-giveUp:
			return errors.New("client: connection lost")
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

func (s *session) done() bool {
	if s.cfg.StopAfter > 0 && s.have && s.state.Frame >= s.cfg.StopAfter {
		return true
	}
	return s.ended && (s.res.EndReason != proto.EndFinished || s.have && s.state.Frame >= s.endAt)
}

// farewell repeats the last report a few times, in case the simulated network eats some.
func (s *session) farewell(ctx context.Context) error {
	if s.res.Ended && s.state.Frame == s.endAt && sim.Checksum(s.state) != s.res.EndChecksum {
		s.res.Mismatches++
	}
	if s.state.Frame <= s.first {
		return nil
	}
	repeat := 1
	if s.cfg.Wrap != nil {
		repeat = 10
	}
	for i := range repeat {
		if i > 0 {
			select {
			case <-time.After(40 * time.Millisecond):
			case <-ctx.Done():
				return ctx.Err()
			}
		}
		if err := s.report(ctx, s.state.Frame-1); err != nil {
			return nil // the server may have closed first; nothing is left to say
		}
	}
	if s.cfg.Wrap != nil { // let delayed messages out
		select {
		case <-time.After(400 * time.Millisecond):
		case <-ctx.Done():
		}
	}
	return nil
}

// settle waits until the server has read everything. Closing a connection on which messages are still
// arriving can make the network throw away those that the server has not read yet.
func (s *session) settle(ctx context.Context, incoming <-chan []byte) {
	const last = 1<<32 - 1
	s.buf = proto.AppendPing(s.buf[:0], last, 0)
	if s.t.Write(ctx, s.buf) != nil {
		return
	}
	timeout := time.After(time.Second)
	var msg proto.ServerMessage
	for {
		select {
		case b, ok := <-incoming:
			if !ok || proto.DecodeServer(b, &msg) != nil || msg.Type == proto.TypePong && msg.Seq == last {
				return
			}
		case <-timeout:
			return
		case <-ctx.Done():
			return
		}
	}
}

func (s *session) handle(ctx context.Context, m *proto.ServerMessage, now time.Time) error {
	switch m.Type {
	case proto.TypeMatchStart:
		s.res.Slot = int(m.MatchStart.Slot)
		s.delay = int(m.MatchStart.InputDelay)
		if !m.MatchStart.Resumed && !s.have {
			st, err := sim.NewMatch(m.MatchStart.Seed, m.MatchStart.Chars[:m.MatchStart.Players])
			if err != nil {
				return err
			}
			s.adopt(&st)
			return s.advance(ctx)
		}
	case proto.TypeSnapshot:
		if !s.lastAt.IsZero() {
			s.res.MaxStall = max(s.res.MaxStall, now.Sub(s.lastAt))
		}
		s.lastAt = now
		s.clock.snapshot(now, m.Snapshot.Frame)
		s.store(&m.Snapshot)
		return s.advance(ctx)
	case proto.TypeFullState:
		return s.fullState(ctx, m)
	case proto.TypePong:
		s.clock.pong(now, now.Sub(s.start)-time.Duration(m.Time))
	case proto.TypeLobby:
		s.begin = m.Lobby.You == 0 && len(m.Lobby.Members) == s.cfg.Players && !m.Lobby.Starting
	case proto.TypeError:
		s.res.ServerError = m.Text
	case proto.TypeMatchEnd:
		s.ended, s.endAt = true, m.Frame
		s.res.Ended, s.res.EndReason, s.res.MatchResult, s.res.EndChecksum = true, m.Reason, m.Result, m.Checksum
	}
	return nil
}

func (s *session) adopt(st *sim.State) {
	s.state, s.have, s.first = *st, true, st.Frame
}

// fullState decides whether a full state replaces the local one.
func (s *session) fullState(ctx context.Context, m *proto.ServerMessage) error {
	switch {
	case !s.have:
	case m.Reason == proto.FullResync:
		s.res.Resyncs++
	case m.State.Frame > s.state.Frame+gapPatience:
		s.res.Gaps += m.State.Frame - s.state.Frame
	default:
		return nil
	}
	s.adopt(&m.State)
	return s.advance(ctx)
}

// at returns the record of a frame, recycling the slot of a much older one.
func (s *session) at(frame uint32) *record {
	r := &s.hist[frame%historySize]
	if r.frame != frame {
		*r = record{frame: frame}
	}
	return r
}

func (s *session) store(snap *proto.Snapshot) {
	r := s.at(snap.Frame)
	r.sum, r.hasSum = snap.Checksum, true
	for i := range uint32(snap.Count) {
		r := s.at(snap.Frame - i)
		if r.hasInput {
			continue
		}
		a := &snap.History[i]
		r.in, r.hasInput = a.In, true
		if a.Source[s.res.Slot] != proto.SourceReal {
			s.res.Predicted++
		}
	}
	if r.simulated {
		s.compare(r)
	}
}

func (s *session) compare(r *record) {
	s.res.Compared++
	if r.sum != r.local {
		s.res.Mismatches++
	}
}

// advance simulates every frame whose inputs are known, in order.
func (s *session) advance(ctx context.Context) error {
	for s.have {
		if s.cfg.StopAfter > 0 && s.state.Frame >= s.cfg.StopAfter {
			return nil
		}
		frame := s.state.Frame
		r := s.at(frame)
		if !r.hasInput {
			return nil
		}
		s.state = sim.Step(s.state, r.in)
		if s.cfg.Tamper != nil {
			s.cfg.Tamper(frame, &s.state)
		}
		r.local, r.simulated = sim.Checksum(s.state), true
		if r.hasSum {
			s.compare(r)
		}
		if s.cfg.OnFrame != nil {
			s.cfg.OnFrame(frame, r.local)
		}
		if (frame+1)%uint32(s.cfg.ReportEvery) == 0 {
			_ = s.report(ctx, frame) // a lost connection shows when reading
		}
	}
	return nil
}

// report sends the checksums of the last ReportSpan frames up to and including last.
func (s *session) report(ctx context.Context, last uint32) error {
	first := s.first
	if span := uint32(s.cfg.ReportSpan); last+1 > first+span {
		first = last + 1 - span
	}
	var sums [proto.MaxReport]uint64
	n := 0
	for f := first; f <= last; f++ {
		sums[n] = s.at(f).local
		n++
	}
	s.buf = proto.AppendChecksumReport(s.buf[:0], first, sums[:n])
	return s.t.Write(ctx, s.buf)
}

// tick runs at the frame rate: heartbeats, and the inputs that are due.
func (s *session) tick(ctx context.Context, now time.Time) error {
	// Four pings a second at first, for a quick RTT estimate, then one.
	elapsed := now.Sub(s.start)
	due := uint32(elapsed/(250*time.Millisecond)) + 1
	if elapsed > 2*time.Second {
		due = 8 + uint32((elapsed-2*time.Second)/time.Second) + 1
	}
	if due > s.pings {
		s.pings = due
		s.buf = proto.AppendPing(s.buf[:0], due, uint64(elapsed))
		if err := s.t.Write(ctx, s.buf); err != nil {
			return err
		}
		if s.begin && !s.have {
			s.buf = proto.AppendBegin(s.buf[:0])
			if err := s.t.Write(ctx, s.buf); err != nil {
				return err
			}
		}
	}
	if !s.have || !s.clock.ready() || s.ended {
		return nil
	}
	aim := s.clock.target(now, s.delay)
	// Frames that can no longer arrive in time are pointless; one per frame otherwise.
	s.next = max(s.next, s.clock.arrivalFrame(now)+1, 1)
	for ; s.next <= aim; s.next++ {
		in := s.cfg.Input(&s.state, s.res.Slot, uint32(s.next))
		s.buf = proto.AppendInput(s.buf[:0], uint32(s.next), in)
		if err := s.t.Write(ctx, s.buf); err != nil {
			return err
		}
	}
	return nil
}
