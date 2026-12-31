// Package harness tests the whole stack end to end: real clients and the real server over
// loopback TCP, with latency, jitter, loss and reordering injected per message.
package harness

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"streetchampion/internal/client"
	"streetchampion/internal/match"
	"streetchampion/internal/metrics"
	gamenet "streetchampion/internal/net"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
	"streetchampion/internal/sim"
)

type server struct {
	url     string
	manager *match.Manager
	metrics *metrics.Metrics
	game    *gamenet.Server
}

func startServer(t *testing.T, mod func(*room.Config)) *server {
	t.Helper()
	cfg := room.DefaultConfig()
	if mod != nil {
		mod(&cfg)
	}
	log := slog.New(slog.NewTextHandler(testWriter{t}, &slog.HandlerOptions{Level: slog.LevelWarn}))
	s := &server{metrics: new(metrics.Metrics)}
	s.manager = match.NewManager(context.Background(), match.Config{MaxRooms: 10, QueueCap: 10, Room: cfg}, log, s.metrics)
	s.game = gamenet.NewServer(gamenet.Config{AllowNoOrigin: true, MaxConnsPerIP: 10}, cfg, s.manager, log, s.metrics)
	mux := http.NewServeMux()
	mux.Handle("GET /ws", s.game)
	h := httptest.NewServer(mux)
	s.url = "ws" + strings.TrimPrefix(h.URL, "http") + "/ws"
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := s.manager.Shutdown(ctx); err != nil {
			t.Error(err)
		}
		if err := s.game.Shutdown(ctx); err != nil {
			t.Error(err)
		}
		h.Close()
	})
	return s
}

type testWriter struct{ t *testing.T }

func (w testWriter) Write(b []byte) (int, error) {
	w.t.Log(strings.TrimSpace(string(b)))
	return len(b), nil
}

type player struct {
	res   client.Result
	err   error
	sums  map[uint32]uint64 // frame -> own checksum
	stats client.ImpairStats
}

// fight plays clients against each other and returns them once all are done. More than two meet in
// a private room.
func fight(t *testing.T, s *server, links []client.Link, cfgs []client.Config) (p []*player, r *room.Room) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Minute)
	defer cancel()
	var wg sync.WaitGroup
	for i, cfg := range cfgs {
		p = append(p, &player{sums: map[uint32]uint64{}})
		if len(cfgs) > 2 {
			cfg.Room, cfg.Players = "BCDF", len(cfgs)
		}
		cfg.URL = s.url
		cfg.Character = [2]string{"ossa_vane", "brug_tallow"}[i%2]
		cfg.OnFrame = func(f uint32, sum uint64) { p[i].sums[f] = sum }
		if links[i] != (client.Link{}) {
			cfg.Wrap = func(ctx context.Context, tr client.Transport) client.Transport {
				return client.Impair(ctx, tr, links[i], links[i], uint64(i+1)*1000, &p[i].stats)
			}
			cfg.ReportEvery, cfg.ReportSpan = 4, 32 // each frame is reported eight times
		}
		wg.Go(func() { p[i].res, p[i].err = client.Run(ctx, cfg) })
	}
	// Keep a handle on the room: it outlives its players by 30 s.
	for r == nil {
		if rooms := s.manager.Rooms(); len(rooms) > 0 {
			r = rooms[0]
		} else if ctx.Err() != nil {
			t.Fatal("no room was created")
		}
		time.Sleep(5 * time.Millisecond)
	}
	wg.Wait()
	return p, r
}

// checkIdentical asserts that all clients and the server agree on each of the frames.
func checkIdentical(t *testing.T, p []*player, r *room.Room, frames uint32) {
	t.Helper()
	for i := range p {
		if p[i].err != nil {
			t.Fatalf("player %d: %v", i, p[i].err)
		}
		if p[i].res.Mismatches != 0 || p[i].res.Gaps != 0 || p[i].res.Resyncs != 0 {
			t.Errorf("player %d: %+v", i, p[i].res)
		}
		if len(p[i].sums) != int(frames) {
			t.Errorf("player %d simulated %d frames, want %d", i, len(p[i].sums), frames)
		}
	}
	for f := range frames {
		a, okA := p[0].sums[f]
		for i := range p {
			if b, okB := p[i].sums[f]; !okA || !okB || a != b {
				t.Fatalf("frame %d: checksums %x (%v) and %x (%v) of player %d", f, a, okA, b, okB, i)
			}
		}
	}
	// The server matched every reported frame of all players against its own history.
	var all [sim.MaxPlayers]uint64
	for i := range p {
		all[i] = uint64(frames)
	}
	st := r.Stats()
	for end := time.Now().Add(2 * time.Second); st.Verified != all && time.Now().Before(end); st = r.Stats() {
		time.Sleep(5 * time.Millisecond) // the last report may still be on its way through the server
	}
	if st.Desyncs != 0 || st.Verified != all {
		t.Errorf("server verified %v of %d frames with %d desyncs", st.Verified, frames, st.Desyncs)
	}
	t.Logf("%d frames; predicted by the server: %v; skipped ticks: %d", frames, st.Predicted, st.Skipped)
	for i := range p {
		t.Logf("player %d: rtt %v, messages %d, dropped %d, reordered %d, compared %d", i, p[i].res.RTT.Round(time.Millisecond),
			p[i].stats.Messages.Load(), p[i].stats.Dropped.Load(), p[i].stats.Reordered.Load(), p[i].res.Compared)
	}
}

func TestImpairedNetwork(t *testing.T) {
	const ms = time.Millisecond
	link := func(delay, jitter time.Duration) client.Link {
		return client.Link{Delay: delay, Jitter: jitter, Loss: 0.02, Reorder: 0.05}
	}
	frames := uint32(1800)
	if testing.Short() {
		frames = 600
	}
	for _, tt := range []struct {
		name   string
		links  []client.Link
		frames uint32 // 0: a whole match
	}{
		{"both 50ms", []client.Link{link(50*ms, 10*ms), link(50*ms, 10*ms)}, frames},
		{"both 150ms", []client.Link{link(130*ms, 20*ms), link(130*ms, 20*ms)}, frames},
		{"50ms against 150ms", []client.Link{link(50*ms, 10*ms), link(130*ms, 20*ms)}, frames},
		{"each message 50 to 150ms", []client.Link{link(50*ms, 100*ms), link(50*ms, 100*ms)}, frames},
		{"brawl of three", []client.Link{link(20*ms, 10*ms), link(50*ms, 10*ms), link(100*ms, 20*ms)}, frames},
		{"brawl of four", []client.Link{link(20*ms, 10*ms), link(50*ms, 50*ms), link(100*ms, 20*ms), link(130*ms, 20*ms)}, frames},
		{"whole match", []client.Link{link(50*ms, 20*ms), link(100*ms, 20*ms)}, 0},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if tt.frames == 0 && testing.Short() {
				t.Skip("plays in real time for up to three minutes")
			}
			t.Parallel()
			s := startServer(t, nil)
			cfgs := make([]client.Config, len(tt.links))
			for i := range cfgs {
				cfgs[i].StopAfter = tt.frames
			}
			p, r := fight(t, s, tt.links, cfgs)
			want := tt.frames
			if want == 0 {
				want = uint32(r.Stats().Frames)
				for i := range p {
					if !p[i].res.Ended || p[i].res.EndReason != proto.EndFinished || p[i].res.MatchResult == sim.ResultNone {
						t.Errorf("player %d did not see the match end: %+v", i, p[i].res)
					}
				}
			}
			checkIdentical(t, p, r, want)
			st := r.Stats()
			for i := range p {
				if p[i].stats.Dropped.Load() == 0 || p[i].stats.Reordered.Load() == 0 || st.Predicted[i] == 0 {
					t.Errorf("player %d: the network was not bad enough to prove anything", i)
				}
			}
		})
	}
}

func TestCleanNetwork(t *testing.T) {
	t.Parallel()
	s := startServer(t, nil)
	p, r := fight(t, s, make([]client.Link, 2), []client.Config{{StopAfter: 600}, {StopAfter: 600}})
	checkIdentical(t, p, r, 600)
	for i, n := range r.Stats().Predicted {
		if n > 60 {
			t.Errorf("player %d: %d of 600 frames predicted on loopback", i, n)
		}
	}
}

// A client whose simulation goes wrong is detected, gets a full state, and is right again.
func TestDesyncRecovery(t *testing.T) {
	t.Parallel()
	s := startServer(t, nil)
	tamper := func(frame uint32, st *sim.State) {
		if frame == 200 {
			st.P[0].Health--
		}
	}
	p, r := fight(t, s, make([]client.Link, 2), []client.Config{{StopAfter: 600, Tamper: tamper}, {StopAfter: 600}})
	if p[0].err != nil || p[1].err != nil {
		t.Fatal(p[0].err, p[1].err)
	}
	if p[0].res.Resyncs != 1 || p[0].res.Mismatches == 0 || r.Stats().Desyncs == 0 {
		t.Errorf("desync not handled: %+v, server %+v", p[0].res, r.Stats())
	}
	if p[1].res.Mismatches != 0 {
		t.Error("the healthy client was affected")
	}
	for f := uint32(300); f < 600; f++ {
		if p[0].sums[f] != p[1].sums[f] {
			t.Fatalf("frame %d still differs after the resync", f)
		}
	}
}

// Losing the connection and coming back with the token continues the same match.
func TestReconnect(t *testing.T) {
	t.Parallel()
	s := startServer(t, nil)
	var token string
	ctx, cancel := context.WithTimeout(t.Context(), time.Minute)
	defer cancel()
	opponent := make(chan client.Result, 1)
	go func() {
		res, err := client.Run(ctx, client.Config{URL: s.url, Character: "brug_tallow", StopAfter: 500})
		if err != nil {
			t.Error(err)
		}
		opponent <- res
	}()
	first, err := client.Run(ctx, client.Config{URL: s.url, Character: "ossa_vane", StopAfter: 120,
		OnWelcome: func(w proto.Welcome) { token = w.Token }})
	if err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Second)
	second, err := client.Run(ctx, client.Config{URL: s.url, Token: token, StopAfter: 500})
	if err != nil {
		t.Fatal(err)
	}
	if second.PlayerID != first.PlayerID || second.Slot != first.Slot {
		t.Errorf("came back as someone else: %+v, %+v", first, second)
	}
	if second.Mismatches != 0 || second.Compared == 0 {
		t.Errorf("after reattaching: %+v", second)
	}
	if o := <-opponent; o.Mismatches != 0 || o.Frames != 500 {
		t.Errorf("opponent: %+v", o)
	}
}
