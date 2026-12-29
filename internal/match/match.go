// Package match pairs players, starts and tracks rooms, and issues session tokens.
package match

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"log/slog"
	"slices"
	"sync"
	"sync/atomic"

	"streetchampion/internal/metrics"
	"streetchampion/internal/room"
)

// Errors returned to a joining client.
var (
	ErrQueueFull    = errors.New("matchmaking queue is full")
	ErrShuttingDown = errors.New("server is shutting down")
	ErrBadToken     = errors.New("unknown or expired token")
)

// Config limits the manager.
type Config struct {
	MaxRooms int
	QueueCap int
	Room     room.Config
}

// tokenKey is the SHA-256 of a session token. Only the hash is kept, so neither a log line
// nor a memory dump of the session table reveals a usable token, and lookups leak no timing.
type tokenKey [sha256.Size]byte

// Session is one player, from joining until the end of the room.
type Session struct {
	ID   string // public player ID, safe to log
	key  tokenKey
	char uint8

	client  room.Client // while queued; guarded by Manager.mu
	binding atomic.Pointer[binding]
}

type binding struct {
	room *room.Room
	slot int
}

// Room returns the player's room and slot, or nil while queued.
func (s *Session) Room() (*room.Room, int) {
	if b := s.binding.Load(); b != nil {
		return b.room, b.slot
	}
	return nil, 0
}

// Manager owns the queue and the set of rooms.
type Manager struct {
	cfg     Config
	log     *slog.Logger
	metrics *metrics.Metrics

	ctx    context.Context // parent of all rooms
	cancel context.CancelFunc
	wg     sync.WaitGroup // running rooms

	mu       sync.Mutex
	closed   bool
	queue    []*Session // oldest first
	sessions map[tokenKey]*Session
	rooms    map[*room.Room][2]*Session
}

// NewManager returns a manager whose rooms end when ctx does.
func NewManager(ctx context.Context, cfg Config, log *slog.Logger, m *metrics.Metrics) *Manager {
	ctx, cancel := context.WithCancel(ctx)
	return &Manager{
		cfg: cfg, log: log, metrics: m, ctx: ctx, cancel: cancel,
		queue:    make([]*Session, 0, cfg.QueueCap),
		sessions: make(map[tokenKey]*Session, 2*cfg.MaxRooms),
		rooms:    make(map[*room.Room][2]*Session, cfg.MaxRooms),
	}
}

// NewSession issues a session and its secret token. Enqueue makes it take effect.
func (m *Manager) NewSession(char uint8) (*Session, string) {
	var token [32]byte
	var id [8]byte
	rand.Read(token[:]) // never fails: the runtime aborts if the OS has no randomness
	rand.Read(id[:])
	return &Session{ID: hex.EncodeToString(id[:]), key: sha256.Sum256(token[:]), char: char},
		base64.RawURLEncoding.EncodeToString(token[:])
}

// Enqueue puts a new session in the queue and starts a match if it can.
func (m *Manager) Enqueue(s *Session, c room.Client) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	switch {
	case m.closed:
		return ErrShuttingDown
	case len(m.queue) >= m.cfg.QueueCap:
		return ErrQueueFull
	}
	s.client = c
	m.sessions[s.key] = s
	m.queue = append(m.queue, s)
	m.pair()
	return nil
}

// Lookup finds the session that a token belongs to. Only players in a room can reattach.
func (m *Manager) Lookup(token string) (*Session, error) {
	raw, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(raw) != 32 {
		return nil, ErrBadToken
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	s := m.sessions[sha256.Sum256(raw)]
	if s == nil || s.binding.Load() == nil {
		return nil, ErrBadToken
	}
	return s, nil
}

// Resume attaches a new connection to the session's room.
func (m *Manager) Resume(ctx context.Context, s *Session, c room.Client) error {
	r, slot := s.Room()
	if r == nil {
		return ErrBadToken
	}
	if err := r.Attach(ctx, slot, c); err != nil {
		if errors.Is(err, room.ErrGone) {
			return ErrBadToken
		}
		return err
	}
	return nil
}

// Leave records that a connection is gone. A queued player loses the place in the queue; a
// player in a room can still reattach.
func (m *Manager) Leave(ctx context.Context, s *Session, c room.Client) {
	m.mu.Lock()
	if i := slices.Index(m.queue, s); i >= 0 && s.client == c {
		m.queue = slices.Delete(m.queue, i, i+1)
		m.metrics.QueuedPlayers.Store(int64(len(m.queue)))
		delete(m.sessions, s.key)
	}
	m.mu.Unlock()
	if r, slot := s.Room(); r != nil {
		if err := r.Detach(ctx, slot, c); err != nil && !errors.Is(err, room.ErrGone) {
			m.log.Warn("detach failed", "room_id", r.ID(), "player_id", s.ID, "err", err)
		}
	}
}

// pair starts matches while there are two waiting players and a free room. m.mu is held.
func (m *Manager) pair() {
	for !m.closed && len(m.queue) >= 2 && len(m.rooms) < m.cfg.MaxRooms {
		pair := [2]*Session{m.queue[0], m.queue[1]}
		m.queue = slices.Delete(m.queue, 0, 2)
		m.startRoom(pair)
	}
	m.metrics.QueuedPlayers.Store(int64(len(m.queue)))
}

func (m *Manager) startRoom(pair [2]*Session) {
	var id, seed [8]byte
	rand.Read(id[:])
	rand.Read(seed[:])
	var players [2]room.Player
	for i, s := range pair {
		players[i] = room.Player{ID: s.ID, Char: s.char, Client: s.client}
	}
	r, err := room.New(id, binary.LittleEndian.Uint64(seed[:]), players, m.cfg.Room, m.log, m.metrics)
	if err != nil {
		m.log.Error("cannot create room", "err", err)
		for _, s := range pair {
			s.client.Close(room.CloseInternal)
			delete(m.sessions, s.key)
		}
		return
	}
	for i, s := range pair {
		s.client = nil
		s.binding.Store(&binding{r, i})
	}
	m.rooms[r] = pair
	m.metrics.Rooms.Add(1)
	m.metrics.Matches.Add(1)
	m.wg.Go(func() {
		r.Run(m.ctx)
		m.roomDone(r)
	})
}

func (m *Manager) roomDone(r *room.Room) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, s := range m.rooms[r] {
		delete(m.sessions, s.key)
	}
	delete(m.rooms, r)
	m.metrics.Rooms.Add(-1)
	m.pair()
}

// Rooms returns the current rooms, for tests and diagnostics.
func (m *Manager) Rooms() []*room.Room {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]*room.Room, 0, len(m.rooms))
	for r := range m.rooms {
		out = append(out, r)
	}
	return out
}

// Shutdown refuses new players, tells everyone, and waits for all rooms to end.
func (m *Manager) Shutdown(ctx context.Context) error {
	m.mu.Lock()
	m.closed = true
	for _, s := range m.queue {
		s.client.Close(room.CloseShutdown)
		delete(m.sessions, s.key)
	}
	m.queue = m.queue[:0]
	m.metrics.QueuedPlayers.Store(0)
	m.mu.Unlock()
	m.cancel()

	done := make(chan struct{})
	go func() {
		m.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
