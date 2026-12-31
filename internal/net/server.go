// Package gamenet is the WebSocket front end: handshake, limits, and one reader and one
// writer goroutine per connection. The directory is called net; the package is not, to keep
// the standard library's name free.
package gamenet

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/netip"
	"time"

	"github.com/coder/websocket"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/match"
	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
)

const handshakeTimeout = 5 * time.Second

// Config is the connection policy.
type Config struct {
	AllowedOrigins []string // lower case, scheme://host[:port]
	AllowNoOrigin  bool     // accept non-browser clients
	MaxConnsPerIP  int
	TrustedProxies []netip.Prefix
}

// Server upgrades HTTP requests and runs the connections.
type Server struct {
	cfg     Config
	rooms   room.Config
	manager *match.Manager
	log     *slog.Logger
	metrics *metrics.Metrics
	conns   tracker
}

// NewServer returns the handler for the game endpoint.
func NewServer(cfg Config, rooms room.Config, m *match.Manager, log *slog.Logger, mt *metrics.Metrics) *Server {
	return &Server{cfg: cfg, rooms: rooms, manager: m, log: log, metrics: mt,
		conns: tracker{max: cfg.MaxConnsPerIP, perIP: make(map[netip.Addr]*caller)}}
}

// DataHash is the hex form of the game data hash used in the handshake.
func DataHash() string { return fmt.Sprintf("%016x", gamedata.Data.Hash) }

// Shutdown refuses new connections and waits for the existing ones, which the match
// manager's shutdown has told to close.
func (s *Server) Shutdown(ctx context.Context) error {
	s.conns.close()
	done := make(chan struct{})
	go func() {
		s.conns.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// Refuse makes the server turn away new connections from now on.
func (s *Server) Refuse() { s.conns.close() }

// ServeHTTP runs one connection. Its goroutine becomes the connection's reader.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	refuse := func(status int, why string) {
		s.metrics.RejectedConns.Add(1)
		s.log.Info("connection refused", "remote", r.RemoteAddr, "why", why)
		http.Error(w, why, status)
	}
	if !originAllowed(r, s.cfg.AllowedOrigins, s.cfg.AllowNoOrigin) {
		refuse(http.StatusForbidden, "origin not allowed")
		return
	}
	ip, ok := clientIP(r, s.cfg.TrustedProxies)
	if !ok {
		refuse(http.StatusBadRequest, "bad remote address")
		return
	}
	home := household(ip)
	switch status := s.conns.acquire(home, time.Now()); status {
	case 0:
		defer s.conns.release(home)
	case http.StatusTooManyRequests:
		if r.Header.Get("X-Forwarded-For") != "" {
			s.log.Warn("an address is at its limit; if it belongs to a proxy, add it to DUEL_TRUSTED_PROXIES", "address", ip.String())
		}
		refuse(status, "too many connections from this address")
		return
	default:
		refuse(status, "server is shutting down")
		return
	}

	// Control frames do not count as messages, so they get a limiter of their own.
	pings := new(rateLimiter)
	ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		InsecureSkipVerify: true, // the stricter originAllowed check has already passed
		OnPingReceived:     func(context.Context, []byte) bool { return pings.allow(time.Now()) },
	})
	if err != nil {
		s.metrics.RejectedConns.Add(1)
		return // Accept has replied
	}
	defer func() { _ = ws.CloseNow() }()
	ws.SetReadLimit(proto.MaxMessageSize)
	s.serve(r.Context(), ws, s.log.With("remote_ip", ip.String()))
}

func (s *Server) serve(ctx context.Context, ws *websocket.Conn, log *slog.Logger) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	c := &conn{
		ws: ws, log: log, metrics: s.metrics, cancel: cancel, manager: s.manager,
		out: make(chan *proto.Buf, sendQueue), closing: make(chan closeRequest, 1),
	}
	defer c.recoverPanic("handshake")

	session, token, rejected := s.handshake(ctx, c)
	if rejected != nil {
		s.metrics.RejectedConns.Add(1)
		log.Info("handshake rejected", "code", rejected.Code)
		s.sendJSON(ctx, ws, rejected)
		_ = ws.Close(websocket.StatusPolicyViolation, rejected.Code)
		return
	}
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), writeTimeout)
		defer cancel()
		s.manager.Leave(ctx, session, c, c.quit)
	}()
	s.metrics.ConnectedPlayers.Add(1)
	defer s.metrics.ConnectedPlayers.Add(-1)
	c.log.Info("player connected")
	defer c.log.Info("player disconnected")

	// The session may already be in a room, whose messages wait in the send queue until the
	// writer starts. The welcome therefore always comes first.
	frame := uint32(0)
	if r, _ := session.Room(); r != nil {
		frame = r.Current()
	}
	if !s.sendJSON(ctx, ws, &proto.Welcome{
		Type: proto.WelcomeType, ProtocolVersion: int(proto.Version), Token: token, PlayerID: session.ID,
		ServerFrame: frame, TickIntervalNS: int64(s.rooms.TickInterval), InputDelay: s.rooms.InputDelay, DataHash: DataHash(),
	}) {
		return
	}
	c.heard.Store(time.Now().UnixNano())
	defer c.closeWhenDone(ctx)()
	written := make(chan struct{})
	go func() {
		defer close(written)
		c.write(ctx)
	}()
	c.read(session)
	// A requested close is left to finish its goodbye, which is bounded by the write and
	// close timeouts. Otherwise the peer is gone and the writer can stop now.
	if !c.ending.Load() {
		cancel()
	}
	<-written
}

// handshake reads the hello and joins or resumes a match.
func (s *Server) handshake(ctx context.Context, c *conn) (*match.Session, string, *proto.HandshakeError) {
	readCtx, cancel := context.WithTimeout(ctx, handshakeTimeout)
	defer cancel()
	typ, raw, err := c.readMessage(readCtx)
	if err != nil {
		return nil, "", proto.Reject("timeout", "no hello received")
	}
	if typ != websocket.MessageText {
		return nil, "", proto.Reject("malformed", "the first message must be a JSON hello")
	}
	hello, rejected := proto.DecodeHello(raw)
	if rejected != nil {
		return nil, "", rejected
	}
	if hello.DataHash != "" && hello.DataHash != DataHash() {
		return nil, "", proto.Reject("bad_data", "game data differs from the server's")
	}
	c.named = hello.Name != nil
	if hello.Token != "" {
		session, err := s.manager.Lookup(hello.Token)
		if err == nil {
			c.log = c.log.With("player_id", session.ID)
			err = s.manager.Resume(readCtx, session, c)
		}
		if err != nil {
			return nil, "", proto.Reject("bad_token", "the token is unknown or has expired")
		}
		return session, hello.Token, nil
	}
	char, ok := gamedata.Data.CharacterID(hello.Character)
	if !ok {
		return nil, "", proto.Reject("unknown_character", "no such character")
	}
	session, token := s.manager.NewSession(char)
	if hello.Name != nil {
		session.Name = *hello.Name
	}
	session.Code, session.Lobby = hello.Room, hello.Lobby
	c.log = c.log.With("player_id", session.ID)
	switch err := s.manager.Enqueue(session, c); {
	case errors.Is(err, match.ErrQueueFull):
		return nil, "", proto.Reject("queue_full", "the matchmaking queue is full")
	case errors.Is(err, match.ErrRoomFull):
		return nil, "", proto.Reject("room_full", "the room has no free seat")
	case err != nil:
		return nil, "", proto.Reject("shutting_down", "the server is shutting down")
	}
	return session, token, nil
}

// sendJSON writes a handshake reply. It runs before the writer goroutine exists.
func (s *Server) sendJSON(ctx context.Context, ws *websocket.Conn, v any) bool {
	b, err := json.Marshal(v)
	if err != nil {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, writeTimeout)
	defer cancel()
	return ws.Write(ctx, websocket.MessageText, b) == nil
}
