package room

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"testing/synctest"
	"time"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/sim"
)

// fakeClient records what a room sends.
type fakeClient struct {
	t      *testing.T
	mu     sync.Mutex
	msgs   []proto.ServerMessage
	closed []CloseReason
	full   atomic.Bool  // refuse messages, like a full queue
	stall  atomic.Int64 // block the next Send for this long, to simulate a slow tick
	panics atomic.Bool
}

func (c *fakeClient) Send(b *proto.Buf) bool {
	defer b.Release()
	if c.panics.Load() {
		panic("boom")
	}
	if c.full.Load() {
		return false
	}
	time.Sleep(time.Duration(c.stall.Swap(0)))
	var m proto.ServerMessage
	if err := proto.DecodeServer(b.B, &m); err != nil {
		c.t.Errorf("room sent an invalid message: %v", err)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.msgs = append(c.msgs, m)
	return true
}

func (c *fakeClient) Close(r CloseReason) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closed = append(c.closed, r)
}

// all returns the messages so far; the elements never change afterwards.
func (c *fakeClient) all() []proto.ServerMessage {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.msgs[:len(c.msgs):len(c.msgs)]
}

func (c *fakeClient) closes() []CloseReason {
	c.mu.Lock()
	defer c.mu.Unlock()
	return slices.Clone(c.closed)
}

func (c *fakeClient) count(typ uint8) (n int) {
	for _, m := range c.all() {
		if m.Type == typ {
			n++
		}
	}
	return n
}

func (c *fakeClient) snapshots() (out []proto.Snapshot) {
	for _, m := range c.all() {
		if m.Type == proto.TypeSnapshot {
			out = append(out, m.Snapshot)
		}
	}
	return out
}

func (c *fakeClient) fullStates(reason uint8) (n int) {
	for _, m := range c.all() {
		if m.Type == proto.TypeFullState && m.Reason == reason {
			n++
		}
	}
	return n
}

type fixture struct {
	*Room
	p   [2]*fakeClient
	m   *metrics.Metrics
	log *bytes.Buffer
	end context.CancelFunc
}

// play runs body against a live room on virtual time, starting half a tick after the match
// began so that sleeping whole ticks never races with the ticker.
func play(t *testing.T, mod func(*Config), body func(*testing.T, *fixture)) {
	synctest.Test(t, func(t *testing.T) {
		cfg := DefaultConfig()
		if mod != nil {
			mod(&cfg)
		}
		f := &fixture{m: new(metrics.Metrics), log: new(bytes.Buffer)}
		f.p = [2]*fakeClient{{t: t}, {t: t}}
		r, err := New([8]byte{1}, 7, []Player{{"alice", 0, f.p[0], "ANA"}, {"bob", 1, f.p[1], ""}}, cfg,
			slog.New(slog.NewTextHandler(f.log, nil)), f.m)
		if err != nil {
			t.Fatal(err)
		}
		f.Room = r
		ctx, cancel := context.WithCancel(t.Context())
		f.end = cancel
		go r.Run(ctx)
		time.Sleep(cfg.TickInterval / 2)
		synctest.Wait()
		body(t, f)
		cancel()
		<-r.Done()
		if n := f.m.ActiveRooms.Load(); n != 0 {
			t.Errorf("active rooms = %d after the end", n)
		}
	})
}

// ticks advances virtual time by n ticks.
func (f *fixture) ticks(n int) {
	time.Sleep(time.Duration(n) * f.cfg.TickInterval)
	synctest.Wait()
}

// feed keeps both players' inputs flowing for n ticks.
func (f *fixture) feed(n int, in [sim.MaxPlayers]sim.Input) {
	for range n {
		for slot := range 2 {
			f.PostInput(slot, f.p[slot], f.Current()+3, in[slot])
		}
		f.ticks(1)
	}
}

func TestStartMessages(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		for slot, c := range f.p {
			if len(c.all()) != 3 || c.all()[0].Type != proto.TypeNames || c.all()[1].Type != proto.TypeMatchStart || c.all()[2].Type != proto.TypeFullState {
				t.Fatalf("player %d got %+v", slot, c.all())
			}
			if n := c.all()[0].Names; !slices.Equal(n, []string{"ANA", ""}) {
				t.Errorf("names %q", n)
			}
			if ms := c.all()[1].MatchStart; int(ms.Slot) != slot || ms.Seed != 7 || ms.InputDelay != 3 || ms.Resumed || ms.TickNanos != uint32(time.Second/60) {
				t.Errorf("match start %+v", ms)
			}
		}
	})
}

func TestFixedRateWithoutInputs(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(600) // nobody ever sends anything; the server must not wait
		if f.Current() != 600 {
			t.Errorf("simulated %d frames in 600 ticks", f.Current())
		}
		snaps := f.p[0].snapshots()
		for i, s := range snaps {
			if int(s.Frame) != i {
				t.Fatalf("snapshot %d is for frame %d", i, s.Frame)
			}
		}
		if n := f.p[0].fullStates(proto.FullPeriodic); n != 5 {
			t.Errorf("%d periodic full states in 600 frames, want 5", n)
		}
		if f.m.Overruns.Load() != 0 {
			t.Errorf("%d overruns", f.m.Overruns.Load())
		}
	})
}

func TestNoCatchUpAfterStall(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(10)
		f.p[0].stall.Store(int64(100 * time.Millisecond)) // six ticks long
		f.ticks(60)
		s := f.Stats()
		if s.Skipped == 0 || uint64(f.Current())+s.Skipped != 70 {
			t.Errorf("frames %d + skipped %d, want 70 in total", f.Current(), s.Skipped)
		}
		if f.m.Overruns.Load() == 0 || !strings.Contains(f.log.String(), "tick overrun") {
			t.Error("the overrun was not counted and logged")
		}
	})
}

func TestInputWindow(t *testing.T) {
	press := sim.Input{Buttons: sim.BtnRight}
	tests := []struct {
		name   string
		offset int // relative to current
		ok     bool
		reason int
	}{
		{"far past", -5, false, metrics.RejectLate},
		{"current", 0, false, metrics.RejectLate},
		{"first acceptable", 1, true, 0},
		{"last acceptable", 7, true, 0},
		{"too early", 8, false, metrics.RejectEarly},
		{"far future", 1 << 30, false, metrics.RejectEarly},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			play(t, nil, func(t *testing.T, f *fixture) {
				f.ticks(20)
				cur := f.Current()
				f.PostInput(0, f.p[0], uint32(int(cur)+tt.offset), press)
				f.ticks(12)
				got := map[uint32]bool{}
				for _, s := range f.p[1].snapshots() {
					if s.History[0].Source[0] == proto.SourceReal {
						got[s.Frame] = s.History[0].In.P[0] == press
					}
				}
				if tt.ok != (len(got) == 1 && got[cur+uint32(tt.offset)]) {
					t.Errorf("real inputs applied: %v", got)
				}
				if !tt.ok && f.m.RejectedInputs[tt.reason].Load() != 1 {
					t.Error("rejection not counted")
				}
			})
		})
	}
	t.Run("duplicate keeps the first", func(t *testing.T) {
		play(t, nil, func(t *testing.T, f *fixture) {
			f.PostInput(0, f.p[0], 2, press)
			f.PostInput(0, f.p[0], 2, sim.Input{Buttons: sim.BtnLeft})
			f.ticks(4)
			if a := f.p[0].snapshots()[2].History[0]; a.In.P[0] != press {
				t.Errorf("applied %+v", a)
			}
			if f.m.RejectedInputs[metrics.RejectDuplicate].Load() != 1 {
				t.Error("duplicate not counted")
			}
		})
	})
	t.Run("only the attached connection counts", func(t *testing.T) {
		play(t, nil, func(t *testing.T, f *fixture) {
			f.PostInput(0, &fakeClient{t: t}, 2, press)
			f.ticks(4)
			if a := f.p[0].snapshots()[2].History[0]; a.Source[0] == proto.SourceReal {
				t.Error("input from a stranger applied")
			}
		})
	})
}

func TestPredictionThenNeutral(t *testing.T) {
	hold := sim.Input{Buttons: sim.BtnRight | sim.BtnDown}
	play(t, nil, func(t *testing.T, f *fixture) {
		f.PostInput(0, f.p[0], 3, hold)
		f.ticks(20)
		for _, s := range f.p[1].snapshots() {
			a := s.History[0]
			want, src := sim.Input{}, proto.SourceNeutral
			switch {
			case s.Frame < 3:
				src = proto.SourcePredicted // repeats of the initial neutral input
			case s.Frame == 3:
				want, src = hold, proto.SourceReal
			case s.Frame <= 9:
				want, src = hold, proto.SourcePredicted
			}
			if a.In.P[0] != want || a.Source[0] != src {
				t.Errorf("frame %d: %+v from %d, want %+v from %d", s.Frame, a.In.P[0], a.Source[0], want, src)
			}
		}
	})
}

// A client that simulates only from the echoed inputs reaches every checksum, including
// frames that were predicted, neutral or ended by a forfeit.
func TestEchoReproducesEveryChecksum(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		for i := range 300 {
			if i%5 != 0 { // leave gaps
				f.PostInput(0, f.p[0], f.Current()+2, sim.Input{Buttons: sim.BtnRight, Move: uint8(i / 7 % 6)})
			}
			if i < 150 {
				f.PostInput(1, f.p[1], f.Current()+4, sim.Input{Buttons: sim.BtnLeft, Move: uint8(i / 11 % 6)})
			}
			f.ticks(1)
		}
		if err := f.Detach(t.Context(), 1, f.p[1]); err != nil {
			t.Fatal(err)
		}
		f.ticks(1000) // long enough for a forfeit and the next round
		s, err := sim.NewMatch(7, []uint8{0, 1})
		if err != nil {
			t.Fatal(err)
		}
		sources, forfeits := [3]int{}, 0
		for _, snap := range f.p[0].snapshots() {
			a := snap.History[0]
			sources[a.Source[0]]++
			if a.In.Forfeit != 0 {
				forfeits++
			}
			if s = sim.Step(s, a.In); sim.Checksum(s) != snap.Checksum {
				t.Fatalf("checksum differs on frame %d", snap.Frame)
			}
		}
		if sources[0] == 0 || sources[1] == 0 || sources[2] == 0 || forfeits != 1 {
			t.Errorf("not exercised: sources %v, forfeits %d", sources, forfeits)
		}
	})
}

func TestSnapshotHistory(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.feed(30, [sim.MaxPlayers]sim.Input{{Buttons: 1}, {Buttons: 2}})
		snaps := f.p[0].snapshots()
		for i, s := range snaps {
			if int(s.Count) != min(i+1, proto.History) {
				t.Fatalf("frame %d: count %d", i, s.Count)
			}
			for j := range int(s.Count) {
				if s.History[j] != snaps[i-j].History[0] {
					t.Fatalf("frame %d: history %d is wrong", i, j)
				}
			}
		}
	})
}

func TestChecksumReportsAndDesync(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(200)
		snaps := f.p[0].snapshots()
		sums := func(first, n int) (out []uint64) {
			for _, s := range snaps[first : first+n] {
				out = append(out, s.Checksum)
			}
			return out
		}
		f.PostReport(0, f.p[0], 170, sums(170, 30))
		f.PostReport(0, f.p[0], 180, sums(180, 20)) // overlap must not count twice
		f.ticks(1)
		if s := f.Stats(); s.Verified != [sim.MaxPlayers]uint64{30, 0} || s.Desyncs != 0 {
			t.Fatalf("after good reports: %+v", s)
		}
		f.PostReport(0, f.p[0], 0, []uint64{1, 2, 3}) // older than 120 frames: unknowable
		f.PostReport(0, f.p[0], 5000, []uint64{1})    // the future
		f.ticks(1)
		if s := f.Stats(); s.Desyncs != 0 {
			t.Fatalf("unverifiable reports counted as desyncs: %+v", s)
		}
		if f.p[0].fullStates(proto.FullResync) != 0 {
			t.Fatal("resync without a desync")
		}
		// Report a wrong checksum for every frame of the next 12 seconds.
		for range 720 {
			f.PostReport(0, f.p[0], f.Current()-1, []uint64{0xbad})
			f.ticks(1)
		}
		if s := f.Stats(); s.Desyncs != 720 {
			t.Errorf("%d desyncs, want 720", s.Desyncs)
		}
		if n := f.p[0].fullStates(proto.FullResync); n != 3 { // at 0, 5 and 10 seconds
			t.Errorf("%d full states in 12 s, want 3", n)
		}
		if f.p[1].fullStates(proto.FullResync) != 0 {
			t.Error("the other player was resynced")
		}
		if !strings.Contains(f.log.String(), "msg=desync") || !strings.Contains(f.log.String(), "player_id=alice") {
			t.Error("desync not logged")
		}
	})
}

func TestPredictionAbuse(t *testing.T) {
	// send returns whether player 0 sends an input for the given frame.
	run := func(t *testing.T, ticks int, send func(int) bool) *fixture {
		var out *fixture
		play(t, nil, func(t *testing.T, f *fixture) {
			for i := range ticks {
				if send(i) {
					f.PostInput(0, f.p[0], f.Current()+1, sim.Input{})
				}
				f.PostInput(1, f.p[1], f.Current()+1, sim.Input{})
				f.ticks(1)
			}
			out = f
		})
		return out
	}
	t.Run("clean", func(t *testing.T) {
		f := run(t, 2000, func(i int) bool { return i%20 != 0 }) // 5%
		if strings.Contains(f.log.String(), "predicted") {
			t.Error("warned at 5%")
		}
	})
	t.Run("warn above 10%", func(t *testing.T) {
		f := run(t, 2000, func(i int) bool { return i%5 != 0 }) // 20%
		if n := strings.Count(f.log.String(), "many predicted frames"); n < 2 || n > 4 {
			t.Errorf("%d warnings in 33 s, want one per 10 s", n)
		}
		if len(f.p[0].closes()) != 1 { // only the shutdown at the end of the test
			t.Errorf("closed: %v", f.p[0].closes())
		}
	})
	t.Run("disconnect above 50%", func(t *testing.T) {
		f := run(t, 1900, func(i int) bool { return i%5 == 0 }) // 80%
		if len(f.p[0].closes()) != 1 || f.p[0].closes()[0] != ClosePrediction {
			t.Errorf("closed: %v", f.p[0].closes())
		}
		if f.m.AbuseKicks.Load() != 1 || f.p[1].closes()[0] == ClosePrediction {
			t.Error("wrong player kicked")
		}
		if n := len(f.p[0].snapshots()); n != longWindow {
			t.Errorf("kicked after %d frames, want %d", n, longWindow)
		}
	})
}

func TestReconnectInTime(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(100)
		_ = f.Detach(t.Context(), 0, f.p[0])
		f.ticks(9 * 60)
		if f.Current() != 640 {
			t.Fatalf("the room stopped simulating: frame %d", f.Current())
		}
		c := &fakeClient{t: t}
		if err := f.Attach(t.Context(), 0, c); err != nil {
			t.Fatal(err)
		}
		f.ticks(120)
		if len(c.all()) < 4 || !c.all()[1].MatchStart.Resumed || c.all()[1].MatchStart.Frame != 640 || c.all()[2].Reason != proto.FullAttach {
			t.Fatalf("reattached client got %+v", c.all()[:3])
		}
		if f.m.Forfeits.Load() != 0 {
			t.Error("forfeit despite returning in time")
		}
		var codes []uint16
		for _, m := range f.p[1].all() {
			if m.Type == proto.TypeNotice {
				codes = append(codes, m.Code)
			}
		}
		if len(codes) != 2 || codes[0] != uint16(proto.NoticePeerLeft) || codes[1] != uint16(proto.NoticePeerReturned) {
			t.Errorf("notices: %v", codes)
		}
		// The old connection's late goodbye must not remove the new one.
		_ = f.Detach(t.Context(), 0, f.p[0])
		before := len(c.all())
		f.ticks(5)
		if len(c.all()) == before {
			t.Error("a stale detach removed the new connection")
		}
		// Taking over a live connection closes it.
		c2 := &fakeClient{t: t}
		_ = f.Attach(t.Context(), 0, c2)
		f.ticks(1)
		if len(c.closes()) != 1 || c.closes()[0] != CloseReplaced {
			t.Errorf("replaced connection: %v", c.closes())
		}
	})
}

func TestAbsenceForfeitsRoundByRound(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		_ = f.Detach(t.Context(), 0, f.p[0])
		f.ticks(599)
		if f.m.Forfeits.Load() != 0 {
			t.Fatal("forfeit before 10 s")
		}
		f.ticks(3)
		if f.m.Forfeits.Load() != 1 {
			t.Fatal("no forfeit after 10 s")
		}
		// Round end (2 s), then a fresh 10 s grace period in round two.
		f.ticks(120 + 590)
		if f.m.Forfeits.Load() != 1 {
			t.Fatal("second round forfeited too soon")
		}
		f.ticks(12)
		if f.m.Forfeits.Load() != 2 {
			t.Fatal("second round not forfeited")
		}
		f.ticks(125)
		last := f.p[1].all()[len(f.p[1].all())-1]
		if last.Type != proto.TypeMatchEnd || last.Result != sim.ResultP2 || last.Reason != proto.EndFinished {
			t.Fatalf("last message %+v", last)
		}
	})
}

// Nobody has to wait for a player who has quit, and a room that all have quit is free at once.
func TestQuittingEndsTheMatch(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(100)
		_ = f.Quit(t.Context(), 0, f.p[1]) // somebody else's connection
		f.ticks(2)
		if f.m.Forfeits.Load() != 0 {
			t.Fatal("a stale goodbye counted")
		}
		_ = f.Quit(t.Context(), 0, f.p[0])
		f.ticks(2)
		if f.m.Forfeits.Load() != 1 {
			t.Fatalf("%d forfeits", f.m.Forfeits.Load())
		}
		f.ticks(2*120 + 5) // the ends of two rounds
		last := f.p[1].all()[len(f.p[1].all())-1]
		if f.p[1].count(proto.TypeMatchEnd) != 1 || !f.Over() || last.Type != proto.TypeSnapshot && last.Result != sim.ResultP2 {
			t.Fatalf("the match goes on: frame %d, %+v", f.Current(), last)
		}
		_ = f.Quit(t.Context(), 1, f.p[1])
		time.Sleep(time.Second)
		select {
		case <-f.Done():
		default:
			t.Error("the empty room is still there")
		}
	})
}

func TestQuitterMayThinkAgain(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(100)
		_ = f.Quit(t.Context(), 0, f.p[0])
		f.ticks(10)
		c := &fakeClient{t: t}
		_ = f.Attach(t.Context(), 0, c)
		f.ticks(600) // well into round two
		if f.m.Forfeits.Load() != 1 || f.Over() {
			t.Errorf("%d forfeits, over: %t", f.m.Forfeits.Load(), f.Over())
		}
	})
}

// A player who sends as much as the connection lets through must not push out a rival's inputs.
func TestFloodDoesNotDropTheRival(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(100)
		for range 60 {
			for range 120 {
				f.PostReport(0, f.p[0], f.Current(), make([]uint64, proto.MaxReport))
			}
			if !f.PostInput(1, f.p[1], f.Current()+3, sim.Input{}) {
				t.Fatal("the rival's input was dropped")
			}
			f.ticks(1)
		}
		if n := f.Stats().Predicted[1]; n > 105 {
			t.Errorf("%d inputs missing", n)
		}
	})
}

// In a brawl the others play on: whoever is gone is out after 10 s, and at once in later rounds, and
// is back in the fight with the round after returning.
func TestAbsenceInABrawl(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		c := make([]*fakeClient, 4)
		players := make([]Player, 4)
		for i := range c {
			c[i] = &fakeClient{t: t}
			players[i] = Player{string(rune('a' + i)), uint8(i % 2), c[i], ""}
		}
		m := new(metrics.Metrics)
		r, err := New([8]byte{1}, 7, players, DefaultConfig(), slog.New(slog.NewTextHandler(io.Discard, nil)), m)
		if err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithCancel(t.Context())
		go r.Run(ctx)
		here := []*fakeClient{c[0], nil, nil, c[3]}
		wait := func(frames int) {
			for range frames {
				for slot, p := range here {
					if p != nil {
						r.PostInput(slot, p, r.Current()+3, sim.Input{})
					}
				}
				time.Sleep(r.cfg.TickInterval)
				synctest.Wait()
			}
		}
		time.Sleep(r.cfg.TickInterval / 2)
		wait(100)
		_ = r.Detach(t.Context(), 1, c[1])
		_ = r.Detach(t.Context(), 2, c[2])
		wait(599)
		if m.Forfeits.Load() != 0 {
			t.Error("out before 10 s")
		}
		wait(3)
		if m.Forfeits.Load() != 2 || r.state.Phase != sim.PhaseFight || r.state.P[1].Health != 0 || r.state.P[3].Health == 0 {
			t.Errorf("%d forfeits, phase %d", m.Forfeits.Load(), r.state.Phase)
		}
		wait(6200 - int(r.Current())) // time is up at 5460, and round 2 begins at 5580
		if r.state.Round != 2 || m.Forfeits.Load() != 4 {
			t.Errorf("round %d, %d forfeits", r.state.Round, m.Forfeits.Load())
		}
		back := &fakeClient{t: t}
		_ = r.Attach(t.Context(), 1, back)
		here[1] = back
		wait(1)
		left := 0
		for _, msg := range back.all() {
			if msg.Type == proto.TypeNotice && msg.Code == uint16(proto.NoticePeerLeft) {
				left++
				if msg.Slot != 2 {
					t.Errorf("player %d is said to be away", msg.Slot)
				}
			}
		}
		if left != 1 || len(back.all()[0].Names) != 4 || back.all()[1].MatchStart.Players != 4 || back.all()[2].State.N != 4 {
			t.Errorf("%d notices, first messages %+v", left, back.all()[:3])
		}
		wait(5700)
		if r.state.Round != 3 || r.state.P[1].Health == 0 || r.state.P[2].Health != 0 {
			t.Errorf("round %d: %+v", r.state.Round, r.state.P)
		}
		if n := c[0].count(proto.TypeNotice); n != 3 {
			t.Errorf("%d notices for a bystander, want 3", n)
		}
		cancel()
		<-r.Done()
	})
}

func TestRoomLifetime(t *testing.T) {
	gone := func(f *fixture) bool {
		select {
		case <-f.Done():
			return true
		default:
			return false
		}
	}
	t.Run("abandoned", func(t *testing.T) {
		play(t, nil, func(t *testing.T, f *fixture) {
			_ = f.Detach(t.Context(), 0, f.p[0])
			f.ticks(300)
			_ = f.Detach(t.Context(), 1, f.p[1])
			f.ticks(29 * 60)
			if gone(f) {
				t.Fatal("destroyed before 30 s")
			}
			f.ticks(2 * 60)
			if !gone(f) {
				t.Fatal("not destroyed after 30 s")
			}
			if err := f.Attach(t.Context(), 0, f.p[0]); err != ErrGone {
				t.Errorf("attach to a dead room: %v", err)
			}
		})
	})
	t.Run("finished", func(t *testing.T) {
		play(t, nil, func(t *testing.T, f *fixture) {
			// Neutral inputs: every round times out as a draw, until the last allowed one.
			f.feed(int(gamedata.Data.Rules.MaxRounds)*(60+3600+120), [sim.MaxPlayers]sim.Input{})
			if n := f.p[0].count(proto.TypeMatchEnd); n != 1 {
				t.Fatalf("%d match ends at frame %d", n, f.Current())
			}
			end := f.Current()
			// Late attachers still learn the result.
			c := &fakeClient{t: t}
			_ = f.Attach(t.Context(), 0, c)
			f.ticks(60)
			if c.count(proto.TypeMatchEnd) != 1 {
				t.Error("no match end after reattaching")
			}
			f.ticks(10 * 60)
			if f.Current() != end {
				t.Error("a finished match kept simulating")
			}
			// The last snapshot has no successor to repeat its inputs, so it is itself repeated.
			if s := c.snapshots(); len(s) < 30 || s[len(s)-1].Frame != end-1 {
				t.Errorf("final snapshot sent %d times", len(s))
			}
			if len(c.closes()) != 1 || c.closes()[0] != CloseMatchOver {
				t.Errorf("lingering client: %v", c.closes())
			}
			f.ticks(28 * 60)
			if gone(f) {
				t.Fatal("destroyed before 30 s")
			}
			f.ticks(3 * 60)
			if !gone(f) {
				t.Fatal("not destroyed after 30 s")
			}
		})
	})
}

func TestShutdownTellsPlayers(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(30)
		f.end()
		<-f.Done()
		for _, c := range f.p {
			last := c.all()[len(c.all())-1]
			if last.Type != proto.TypeMatchEnd || last.Reason != proto.EndShutdown || len(c.closes()) != 1 || c.closes()[0] != CloseShutdown {
				t.Errorf("last message %+v, closed %v", last, c.closes())
			}
		}
	})
}

func TestSlowClientIsDropped(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.ticks(10)
		f.p[0].full.Store(true)
		f.ticks(60)
		if f.Current() != 70 {
			t.Errorf("a slow client delayed the room: frame %d", f.Current())
		}
		if n := f.p[1].count(proto.TypeNotice); n != 1 {
			t.Errorf("%d notices to the opponent", n)
		}
	})
}

func TestPanicEndsOnlyThisRoom(t *testing.T) {
	play(t, nil, func(t *testing.T, f *fixture) {
		f.p[0].panics.Store(true)
		f.ticks(2)
		<-f.Done()
		if f.m.Panics.Load() != 1 || len(f.p[1].closes()) != 1 || f.p[1].closes()[0] != CloseInternal {
			t.Errorf("panics %d, closed %v", f.m.Panics.Load(), f.p[1].closes())
		}
	})
}

// nullClient accepts everything at no cost, to measure the tick alone.
type nullClient struct{}

func (*nullClient) Send(b *proto.Buf) bool { b.Release(); return true }
func (*nullClient) Close(CloseReason)      {}

func benchRoom(tb testing.TB) (*Room, func()) {
	c := [2]*nullClient{{}, {}}
	r, err := New([8]byte{}, 1, []Player{{"a", 0, c[0], ""}, {"b", 1, c[1], ""}}, DefaultConfig(), slog.New(slog.NewTextHandler(io.Discard, nil)), new(metrics.Metrics))
	if err != nil {
		tb.Fatal(err)
	}
	r.metrics.ActiveRooms.Add(1)
	start := r.state
	return r, func() {
		for slot := range 2 {
			r.PostInput(slot, r.seats[slot].client, r.state.Frame+1, sim.Input{Buttons: sim.BtnRight >> slot, Move: uint8(r.state.Frame / 9 % 6)})
		}
		r.lastTick = time.Time{} // ticks run back to back here, so no overrun checks
		r.tick(time.Now())
		if r.state.Phase == sim.PhaseRoundEnd {
			f := r.state.Frame
			r.state = start
			r.state.Frame = f
		}
	}
}

// BenchmarkTick covers the whole tick path: drain inputs, step, checksum, encode, enqueue.
func BenchmarkTick(b *testing.B) {
	_, tick := benchRoom(b)
	b.ReportAllocs()
	for b.Loop() {
		tick()
	}
}
