package main

import (
	"context"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"streetchampion/internal/client"
	"streetchampion/internal/config"
	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
)

func testConfig(t *testing.T, env map[string]string) config.Config {
	t.Helper()
	cfg, err := config.Load(func(k string) string { return env[k] })
	if err != nil {
		t.Fatal(err)
	}
	return cfg
}

// Ending the context is what SIGTERM does. Players must be told, and the process must be
// done within five seconds even while a half-open connection lingers.
func TestRunAndShutdown(t *testing.T) {
	cfg := testConfig(t, map[string]string{"DUEL_ADDR": "127.0.0.1:0", "DUEL_ADMIN_ADDR": "127.0.0.1:0", "DUEL_ALLOW_NO_ORIGIN": "true"})
	ctx, stop := context.WithCancel(t.Context())
	defer stop()
	addrs, exited := make(chan [2]net.Addr, 1), make(chan error, 1)
	go func() {
		exited <- run(ctx, cfg, slog.New(slog.NewTextHandler(io.Discard, nil)), func(g, a net.Addr) { addrs <- [2]net.Addr{g, a} })
	}()
	a := <-addrs
	if err := healthcheck(a[1].String()); err != nil {
		t.Errorf("health check: %v", err)
	}
	halfOpen, err := net.Dial("tcp", a[0].String())
	if err != nil {
		t.Fatal(err)
	}
	defer halfOpen.Close()

	results := make(chan client.Result, 3)
	for _, char := range []string{"ossa_vane", "brug_tallow"} {
		go func() {
			res, err := client.Run(t.Context(), client.Config{URL: "ws://" + a[0].String() + "/ws", Character: char})
			if err != nil {
				t.Error(err)
			}
			results <- res
		}()
	}
	time.Sleep(time.Second)
	begin := time.Now()
	stop()
	for range 2 {
		if r := <-results; !r.Ended || r.EndReason != proto.EndShutdown || r.Mismatches != 0 || r.Frames < 30 {
			t.Errorf("player saw %+v", r)
		}
	}
	if told := time.Since(begin); told > 2*time.Second {
		t.Errorf("players were told after %v", told)
	}
	if err := <-exited; err != nil {
		t.Error(err)
	}
	if took := time.Since(begin); took > 5*time.Second {
		t.Errorf("shutdown took %v", took)
	}
}

func TestAdminAccess(t *testing.T) {
	const token = "0123456789abcdef"
	base := map[string]string{"DUEL_ALLOW_NO_ORIGIN": "true"}
	with := func(kv ...string) map[string]string {
		m := map[string]string{}
		for k, v := range base {
			m[k] = v
		}
		for i := 0; i < len(kv); i += 2 {
			m[kv[i]] = kv[i+1]
		}
		return m
	}
	tests := []struct {
		name, path, auth string
		env              map[string]string
		want             int
	}{
		{"health is open", "/healthz", "", with("DUEL_ADMIN_TOKEN", token), 200},
		{"metrics without a token configured", "/metrics", "", base, 200},
		{"metrics need the token", "/metrics", "", with("DUEL_ADMIN_TOKEN", token), 401},
		{"metrics with the token", "/metrics", "Bearer " + token, with("DUEL_ADMIN_TOKEN", token), 200},
		{"pprof is off by default", "/debug/pprof/", "", base, 404},
		{"pprof on loopback", "/debug/pprof/", "", with("DUEL_PPROF", "true"), 200},
		{"pprof needs the token", "/debug/pprof/", "Bearer wrong", with("DUEL_PPROF", "true", "DUEL_ADMIN_TOKEN", token), 401},
		{"pprof with the token", "/debug/pprof/", "Bearer " + token, with("DUEL_PPROF", "true", "DUEL_ADMIN_TOKEN", token), 200},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodGet, tt.path, nil)
			if tt.auth != "" {
				r.Header.Set("Authorization", tt.auth)
			}
			w := httptest.NewRecorder()
			adminHandler(testConfig(t, tt.env), new(metrics.Metrics)).ServeHTTP(w, r)
			if w.Code != tt.want {
				t.Errorf("status %d, want %d", w.Code, tt.want)
			}
		})
	}
}

func TestMemoryLimit(t *testing.T) {
	for _, tt := range []struct {
		raw   string
		limit int64
		ok    bool
	}{{"1000000000\n", 800000000, true}, {"max\n", 0, false}, {"9223372036854771712", 0, false}, {"", 0, false}} {
		if limit, ok := memoryLimitFrom(tt.raw); limit != tt.limit || ok != tt.ok {
			t.Errorf("%q: %d %v", tt.raw, limit, ok)
		}
	}
}
