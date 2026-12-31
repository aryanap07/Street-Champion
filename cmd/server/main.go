// Command server runs the Street Champion game server. Configuration comes from the environment;
// see internal/config.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"streetchampion/internal/config"
	"streetchampion/internal/gamedata"
	"streetchampion/internal/match"
	"streetchampion/internal/metrics"
	gamenet "streetchampion/internal/net"
	"streetchampion/internal/room"
)

// shutdownBudget leaves a margin inside the 5 s that a SIGTERM may take.
const shutdownBudget = 4 * time.Second

func main() {
	probe := flag.Bool("healthcheck", false, "query /healthz of the running server and exit 0 if it is healthy")
	flag.Parse()

	cfg, err := config.Load(os.Getenv)
	if err != nil {
		fmt.Fprintf(os.Stderr, "invalid configuration:\n%v\n", err)
		os.Exit(2)
	}
	if *probe {
		if err := healthcheck(cfg.AdminAddr); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, cfg, log, nil); err != nil {
		log.Error("server failed", "err", err)
		os.Exit(1)
	}
}

// run serves until ctx ends, then shuts down. ready, if set, receives the bound addresses.
func run(ctx context.Context, cfg config.Config, log *slog.Logger, ready func(game, admin net.Addr)) error {
	limit, source := setMemoryLimit()
	log.Info("starting", "production", cfg.Production, "tls", cfg.TLSCert != "",
		"characters", len(gamedata.Data.Characters), "data_hash", gamenet.DataHash(),
		"max_rooms", cfg.MaxRooms, "memory_limit_bytes", limit, "memory_limit_source", source)

	mt := new(metrics.Metrics)
	rooms := room.DefaultConfig()
	rooms.InputDelay = cfg.InputDelay
	// Rooms outlive ctx: they end during shutdown, after connections are refused.
	manager := match.NewManager(context.WithoutCancel(ctx), match.Config{MaxRooms: cfg.MaxRooms, QueueCap: cfg.QueueCap, Room: rooms}, log, mt)
	game := gamenet.NewServer(gamenet.Config{
		AllowedOrigins: cfg.AllowedOrigins, AllowNoOrigin: cfg.AllowNoOrigin,
		MaxConnsPerIP: cfg.MaxConnsPerIP, TrustedProxies: cfg.TrustedProxies,
	}, rooms, manager, log, mt)

	mux := http.NewServeMux()
	mux.Handle("GET /ws", game)
	mux.HandleFunc("GET /healthz", healthz)
	// The game page, from /web in the image. "GET /ws" is more specific, so it still wins.
	site := newPages("/web")
	go site.compress()
	mux.Handle("GET /", site)
	public := newHTTPServer(mux, log)
	if cfg.TLSCert != "" {
		cert, err := tls.LoadX509KeyPair(cfg.TLSCert, cfg.TLSKey)
		if err != nil {
			return fmt.Errorf("TLS certificate: %w", err)
		}
		public.TLSConfig = &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	}
	admin := newHTTPServer(adminHandler(cfg, mt), log)
	admin.WriteTimeout = 2 * time.Minute // long enough for a CPU profile

	var lc net.ListenConfig
	publicL, err := lc.Listen(ctx, "tcp", cfg.Addr)
	if err != nil {
		return err
	}
	adminL, err := lc.Listen(ctx, "tcp", cfg.AdminAddr)
	if err != nil {
		_ = publicL.Close()
		return err
	}
	failed := make(chan error, 2)
	go func() {
		if public.TLSConfig != nil {
			failed <- public.ServeTLS(publicL, "", "")
		} else {
			failed <- public.Serve(publicL)
		}
	}()
	go func() { failed <- admin.Serve(adminL) }()
	log.Info("listening", "addr", publicL.Addr().String(), "admin_addr", adminL.Addr().String(), "pprof", cfg.PprofEnabled)
	if ready != nil {
		ready(publicL.Addr(), adminL.Addr())
	}

	var cause error
	select {
	case <-ctx.Done():
	case cause = <-failed:
	}

	begin := time.Now()
	log.Info("shutting down", "active_rooms", mt.ActiveRooms.Load(), "players", mt.ConnectedPlayers.Load())
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownBudget)
	defer cancel()
	game.Refuse()
	// http.Server.Shutdown closes the listeners at once but may then wait for idle or
	// half-open connections, so players are told in parallel.
	listeners := make(chan error, 2)
	go func() { listeners <- public.Shutdown(ctx) }()
	go func() { listeners <- admin.Shutdown(ctx) }()
	err = errors.Join(manager.Shutdown(ctx), game.Shutdown(ctx), <-listeners, <-listeners)
	if err != nil {
		log.Warn("shutdown incomplete, exiting anyway", "err", err)
	}
	log.Info("stopped", "took", time.Since(begin).Round(time.Millisecond))
	return cause
}

func newHTTPServer(h http.Handler, log *slog.Logger) *http.Server {
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true) // WebSocket upgrades need HTTP/1.1
	return &http.Server{
		Handler:           h,
		Protocols:         protocols,
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       5 * time.Second,
		MaxHeaderBytes:    16 << 10,
		ErrorLog:          slog.NewLogLogger(log.Handler(), slog.LevelDebug),
	}
}
