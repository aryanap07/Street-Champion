package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"math"
	"net"
	"net/http"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"streetchampion/internal/client"
	"streetchampion/internal/proto"
	"streetchampion/internal/sim"
)

// totals are the clients' side of a load test.
type totals struct {
	matches, frames, compared, mismatches, failures atomic.Uint64
	gaps, resyncs                                   atomic.Uint64
	running                                         atomic.Bool // false once the test is stopping
	maxStall                                        atomic.Int64
	lastErr                                         atomic.Value
}

// load keeps o.rooms rooms busy and measures the server through its metrics endpoint.
func load(ctx context.Context, o *options) error {
	if o.players < 2 || o.players > sim.MaxPlayers {
		return fmt.Errorf("-players must be 2 to %d", sim.MaxPlayers)
	}
	if _, err := scrape(ctx, o.metrics); err != nil {
		return fmt.Errorf("the server's metrics are needed: %w", err)
	}
	clientCtx, stopClients := context.WithCancel(ctx)
	defer stopClients()
	var tot totals
	tot.running.Store(true)
	var wg sync.WaitGroup
	n := o.players * o.rooms
	for i := range n {
		wg.Go(func() {
			if sleep(clientCtx, o.ramp*time.Duration(i)/time.Duration(n)) {
				worker(clientCtx, o, i, &tot)
			}
		})
	}
	fmt.Printf("load generator: %s\nconnecting %d clients over %v\n", hardware(), n, o.ramp)
	if !sleep(ctx, o.ramp+3*time.Second) {
		return ctx.Err()
	}
	before, err := scrape(ctx, o.metrics)
	if err != nil {
		return err
	}
	begin := time.Now()
	minRooms, sumRooms, samples := math.Inf(1), 0.0, 0.0
	for time.Since(begin) < o.duration {
		if !sleep(ctx, time.Second) {
			return ctx.Err()
		}
		m, err := scrape(ctx, o.metrics)
		if err != nil {
			return err
		}
		rooms := m["duel_active_rooms"]
		minRooms, sumRooms, samples = min(minRooms, rooms), sumRooms+rooms, samples+1
	}
	after, err := scrape(ctx, o.metrics)
	if err != nil {
		return err
	}
	elapsed := time.Since(begin)
	tot.running.Store(false)
	stopClients()
	wg.Wait()

	diff := func(name string) float64 { return after[name] - before[name] }
	const tick = "duel_tick_duration_seconds"
	ticks := diff(tick + "_count")
	fmt.Printf("measured %v; active rooms: %.1f on average, %.0f at least\n", elapsed.Round(time.Millisecond), sumRooms/samples, minRooms)
	fmt.Printf("server ticks: %.0f (%.2f per room and second)\n", ticks, ticks/elapsed.Seconds()/(sumRooms/samples))
	fmt.Printf("tick duration: mean %s, p50 %s, p99 %s, p99.9 %s (interpolated in sqrt(2) buckets)\n",
		micros(diff(tick+"_sum")/ticks), micros(quantile(before, after, tick, 0.5)),
		micros(quantile(before, after, tick, 0.99)), micros(quantile(before, after, tick, 0.999)))
	fmt.Printf("overruns (interval > 17.67 ms): %.0f (%.4f%% of ticks); skipped ticks: %.0f\n",
		diff("duel_tick_overruns_total"), 100*diff("duel_tick_overruns_total")/ticks, diff("duel_ticks_skipped_total"))
	fmt.Printf("server: desyncs %.0f, checksums verified %.0f, predicted ratio %.4f, prediction kicks %.0f\n",
		diff("duel_desyncs_total"), diff("duel_checksums_verified_total"),
		diff("duel_predicted_frames_total")/diff("duel_player_frames_total"), diff("duel_prediction_kicks_total"))
	for name := range after {
		if strings.HasPrefix(name, "duel_dropped") || strings.HasPrefix(name, "duel_rejected") || name == "duel_panics_total" {
			if d := diff(name); d != 0 {
				fmt.Printf("server: %s %.0f\n", name, d)
			}
		}
	}
	fmt.Printf("clients: %d finished matches, %d frames simulated, %d compared, %d mismatches, %d gaps, %d resyncs, %d failures, longest gap between snapshots %v\n",
		tot.matches.Load()/uint64(o.players), tot.frames.Load(), tot.compared.Load(), tot.mismatches.Load(), tot.gaps.Load(), tot.resyncs.Load(),
		tot.failures.Load(), time.Duration(tot.maxStall.Load()).Round(time.Microsecond))
	if tot.mismatches.Load() > 0 || tot.failures.Load() > 0 || diff("duel_desyncs_total") > 0 {
		return fmt.Errorf("the load test saw errors, the last one: %v", tot.lastErr.Load())
	}
	if minRooms < float64(o.rooms)*0.9 {
		return errors.New("fewer rooms were active than intended")
	}
	return nil
}

// worker plays match after match.
func worker(ctx context.Context, o *options, i int, tot *totals) {
	cfg := client.Config{URL: o.url, Origin: o.origin, Character: []string{"ossa_vane", "brug_tallow"}[i%2]}
	if o.players > 2 { // they meet in a room of their own
		cfg.Players = o.players
		for k := i / o.players; len(cfg.Room) < proto.RoomSize; k /= len(proto.RoomAlphabet) {
			cfg.Room += string(proto.RoomAlphabet[k%len(proto.RoomAlphabet)])
		}
	}
	dialer := &net.Dialer{Timeout: 5 * time.Second}
	source := i / o.perSource
	if o.xff {
		cfg.Header = http.Header{"X-Forwarded-For": {fmt.Sprintf("10.99.%d.%d", source/250, source%250+1)}}
	} else if strings.Contains(o.url, "//127.") || strings.Contains(o.url, "//localhost") {
		dialer.LocalAddr = &net.TCPAddr{IP: net.IPv4(127, 0, byte(1+source/250), byte(source%250+1))}
	}
	cfg.HTTPClient = &http.Client{Transport: &http.Transport{DialContext: dialer.DialContext, DisableKeepAlives: true}}
	for ctx.Err() == nil {
		res, err := client.Run(ctx, cfg)
		tot.frames.Add(uint64(res.Frames))
		tot.compared.Add(res.Compared)
		tot.mismatches.Add(res.Mismatches)
		tot.gaps.Add(uint64(res.Gaps))
		tot.resyncs.Add(uint64(res.Resyncs))
		for old := tot.maxStall.Load(); int64(res.MaxStall) > old && !tot.maxStall.CompareAndSwap(old, int64(res.MaxStall)); old = tot.maxStall.Load() {
		}
		if res.Ended {
			tot.matches.Add(1)
		}
		if err != nil && tot.running.Load() {
			tot.failures.Add(1)
			tot.lastErr.Store(err.Error())
			sleep(ctx, time.Second)
		}
	}
}

func sleep(ctx context.Context, d time.Duration) bool {
	select {
	case <-time.After(d):
		return true
	case <-ctx.Done():
		return false
	}
}

// scrape reads a Prometheus text page into a map keyed by the series as written.
func scrape(ctx context.Context, url string) (map[string]float64, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	if token := os.Getenv("DUEL_ADMIN_TOKEN"); token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("metrics: %s", resp.Status)
	}
	out := make(map[string]float64)
	sc := bufio.NewScanner(resp.Body)
	for sc.Scan() {
		name, value, ok := strings.Cut(sc.Text(), " ")
		if !ok || strings.HasPrefix(name, "#") {
			continue
		}
		if out[name], err = strconv.ParseFloat(value, 64); err != nil {
			return nil, err
		}
	}
	return out, sc.Err()
}

// quantile interpolates within the histogram bucket that holds the quantile, like
// Prometheus's histogram_quantile.
func quantile(before, after map[string]float64, name string, q float64) float64 {
	type bucket struct{ le, n float64 }
	var buckets []bucket
	for series, v := range after {
		le, ok := strings.CutPrefix(series, name+`_bucket{le="`)
		if !ok {
			continue
		}
		bound, err := strconv.ParseFloat(strings.TrimSuffix(le, `"}`), 64)
		if err != nil {
			continue
		}
		buckets = append(buckets, bucket{bound, v - before[series]})
	}
	rank := q * (after[name+"_count"] - before[name+"_count"])
	lower, upper := bucket{}, bucket{math.Inf(1), math.Inf(1)}
	for _, b := range buckets {
		if b.n < rank && b.le > lower.le {
			lower = b
		}
		if b.n >= rank && b.le < upper.le {
			upper = b
		}
	}
	if math.IsInf(upper.le, 1) {
		return lower.le
	}
	return lower.le + (upper.le-lower.le)*(rank-lower.n)/(upper.n-lower.n)
}

func micros(seconds float64) string { return fmt.Sprintf("%.1f µs", seconds*1e6) }

func hardware() string {
	model := "unknown CPU"
	if b, err := os.ReadFile("/proc/cpuinfo"); err == nil {
		for line := range strings.Lines(string(b)) {
			if k, v, ok := strings.Cut(line, ":"); ok && strings.TrimSpace(k) == "model name" {
				model = strings.TrimSpace(v)
				break
			}
		}
	}
	return fmt.Sprintf("%s, %d of %d CPUs usable, %s/%s, %s", model, runtime.GOMAXPROCS(0), runtime.NumCPU(), runtime.GOOS, runtime.GOARCH, runtime.Version())
}
