// Command testclient is the reference client. In play mode it runs one or two clients that
// simulate, verify and report the match. In load mode it fills many rooms and reports the
// server's tick statistics.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"streetchampion/internal/client"
)

type options struct {
	mode, url, character, origin string
	players                      int
	frames                       uint
	link                         client.Link

	rooms     int
	duration  time.Duration
	ramp      time.Duration
	metrics   string
	perSource int
	xff       bool
}

func main() {
	var o options
	flag.StringVar(&o.mode, "mode", "play", "play or load")
	flag.StringVar(&o.url, "url", "ws://127.0.0.1:8080/ws", "game endpoint (ws or wss)")
	flag.StringVar(&o.origin, "origin", "", "Origin header, if the server requires one")
	flag.StringVar(&o.character, "character", "ossa_vane", "play: character of the first client")
	flag.IntVar(&o.players, "players", 2, "play: 1 to wait for an opponent, 2 to play against itself; load: 2 to 4 per room")
	flag.UintVar(&o.frames, "frames", 0, "play: stop after this many frames (0 plays the whole match)")
	flag.DurationVar(&o.link.Delay, "latency", 0, "play: simulated one-way latency")
	flag.DurationVar(&o.link.Jitter, "jitter", 0, "play: simulated jitter, added to the latency")
	flag.Float64Var(&o.link.Loss, "loss", 0, "play: simulated message loss, 0 to 1")
	flag.Float64Var(&o.link.Reorder, "reorder", 0, "play: simulated reordering, 0 to 1")
	flag.IntVar(&o.rooms, "rooms", 100, "load: concurrent rooms")
	flag.DurationVar(&o.duration, "duration", 60*time.Second, "load: measuring time after the ramp-up")
	flag.DurationVar(&o.ramp, "ramp", 5*time.Second, "load: time over which clients connect")
	flag.StringVar(&o.metrics, "metrics", "http://127.0.0.1:9090/metrics", "load: server metrics; DUEL_ADMIN_TOKEN is sent if set")
	flag.IntVar(&o.perSource, "per-source", 8, "load: clients per source address (the server allows 10)")
	flag.BoolVar(&o.xff, "xff", false, "load: vary X-Forwarded-For instead of the loopback source address; "+
		"for a remote server that lists this machine in DUEL_TRUSTED_PROXIES")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	var err error
	switch o.mode {
	case "play":
		err = play(ctx, &o)
	case "load":
		err = load(ctx, &o)
	default:
		err = fmt.Errorf("unknown mode %q", o.mode)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "testclient:", err)
		os.Exit(1)
	}
}

func play(ctx context.Context, o *options) error {
	characters := []string{o.character, "brug_tallow"}
	if o.players < 1 || o.players > 2 {
		return errors.New("-players must be 1 or 2")
	}
	var mu sync.Mutex
	var wg sync.WaitGroup
	var errs []error
	for i := range o.players {
		cfg := client.Config{URL: o.url, Origin: o.origin, Character: characters[i], StopAfter: uint32(o.frames), HTTPClient: http.DefaultClient}
		if o.link != (client.Link{}) {
			cfg.ReportEvery, cfg.ReportSpan = 4, 32
			cfg.Wrap = func(ctx context.Context, t client.Transport) client.Transport {
				return client.Impair(ctx, t, o.link, o.link, uint64(i), new(client.ImpairStats))
			}
		}
		wg.Go(func() {
			res, err := client.Run(ctx, cfg)
			mu.Lock()
			defer mu.Unlock()
			out, _ := json.Marshal(res)
			fmt.Printf("%s: %s\n", cfg.Character, out)
			if err == nil && res.Mismatches > 0 {
				err = fmt.Errorf("%s: %d checksum mismatches", cfg.Character, res.Mismatches)
			}
			errs = append(errs, err)
		})
	}
	wg.Wait()
	return errors.Join(errs...)
}
