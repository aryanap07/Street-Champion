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
	"time"

	"streetchampion/internal/metrics"
	"streetchampion/internal/room"
	"streetchampion/internal/sim"
)

// Errors returned to a joining client.
var (
	ErrQueueFull    = errors.New("matchmaking queue is full")
	ErrRoomFull     = errors.New("private room is full")
	ErrShuttingDown = errors.New("server is shutting down")
	ErrBadToken     = errors.New("unknown or expired token")
)

// presence is how recently a waiting player must have been heard from to be given a match. Clients
// ping at least once a second.
const presence = 1500 * time.Millisecond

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
	Name string // what the player wants to be called; set before Enqueue
	Code string // the private room, or empty to meet anyone; set before Enqueue
	// Lobby says that the player waits for the host of the private room to start; set before Enqueue.
	Lobby bool
	key   tokenKey
	char  uint8

	// While queued; guarded by Manager.mu.
	client room.Client
	joined time.Time
	heard  time.Time // last sign of life
	seen   []byte    // the last Lobby message sent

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
	queue    []*Session              // everybody who waits, oldest first
	waiting  map[wish][]*Session     // the same players by whom they wait for, oldest first
	fights   map[string][]*room.Room // running and lingering matches of lobbies, by room code
	sessions map[tokenKey]*Session
	rooms    map[*room.Room][]*Session
	lobbies  map[string]*lobby // by room code
}

// wish is whom a player waits for: anybody, whoever uses the same code, or the guests of a lobby.
type wish struct {
	code  string
	lobby bool
}

func (s *Session) wish() wish { return wish{s.Code, s.inLobby()} }

// queued counts the players who wait. m.mu is held here and in dequeue.
func (m *Manager) queued() { m.metrics.QueuedPlayers.Store(int64(len(m.queue))) }

// dequeue takes a player out of the queue and reports whether they were in it.
func (m *Manager) dequeue(s *Session) bool {
	i := slices.Index(m.queue, s)
	if i < 0 {
		return false
	}
	m.queue = slices.Delete(m.queue, i, i+1)
	p := s.wish()
	if rest := slices.DeleteFunc(m.waiting[p], func(o *Session) bool { return o == s }); len(rest) > 0 {
		m.waiting[p] = rest
	} else {
		delete(m.waiting, p)
	}
	m.queued()
	return true
}

// NewManager returns a manager whose rooms end when ctx does.
func NewManager(ctx context.Context, cfg Config, log *slog.Logger, m *metrics.Metrics) *Manager {
	ctx, cancel := context.WithCancel(ctx)
	return &Manager{
		cfg: cfg, log: log, metrics: m, ctx: ctx, cancel: cancel,
		queue:    make([]*Session, 0, cfg.QueueCap),
		sessions: make(map[tokenKey]*Session, 2*cfg.MaxRooms),
		rooms:    make(map[*room.Room][]*Session, cfg.MaxRooms),
		lobbies:  make(map[string]*lobby),
		waiting:  make(map[wish][]*Session),
		fights:   make(map[string][]*room.Room),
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
	case s.inLobby() && len(m.members(s.Code, time.Now())) >= sim.MaxPlayers:
		return ErrRoomFull
	}
	if s.inLobby() {
		m.freeSeat(s.Code)
	}
	s.client = c
	s.joined = time.Now()
	s.heard = s.joined
	m.sessions[s.key] = s
	m.queue = append(m.queue, s)
	m.waiting[s.wish()] = append(m.waiting[s.wish()], s)
	m.queued()
	m.seat(s)
	return nil
}

// Present records a sign of life from a player and starts a match if that player was awaited.
func (m *Manager) Present(s *Session) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed || s.client == nil {
		return
	}
	s.heard = time.Now()
	m.seat(s)
}

// seat starts a match for a queued player if it is time to. m.mu is held.
func (m *Manager) seat(s *Session) bool {
	if s.inLobby() {
		return m.gather(s.Code)
	}
	return m.pair(s)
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
	if s == nil {
		return nil, ErrBadToken
	}
	if s.binding.Load() == nil {
		m.evict(s, room.CloseReplaced)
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
// player in a room can still reattach, unless they have quit.
func (m *Manager) Leave(ctx context.Context, s *Session, c room.Client, quit bool) {
	m.leaveQueue(s, c)
	if r, slot := s.Room(); r != nil {
		leave := r.Detach
		if quit {
			leave = r.Quit
		}
		if err := leave(ctx, slot, c); err != nil && !errors.Is(err, room.ErrGone) {
			m.log.Warn("detach failed", "room_id", r.ID(), "player_id", s.ID, "err", err)
		}
	}
}

func (m *Manager) leaveQueue(s *Session, c room.Client) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if s.client != c || !m.dequeue(s) {
		return
	}
	delete(m.sessions, s.key)
	s.client = nil
	if s.inLobby() {
		m.gather(s.Code)
	}
}

// pair starts a match between s and the player who has waited longest for the same private room, or
// for anyone, if there is a free room.
// m.mu is held.
//
// Being in the queue does not prove that a player is still there: a proxy may report a closed
// connection late, and a lost one is noticed only after a while. Whoever left the queue and
// joined again would then meet their own earlier self. So both must have been heard from since
// the later of them joined, which someone who has left cannot do.
func (m *Manager) pair(s *Session) bool {
	if m.closed || len(m.rooms) >= m.cfg.MaxRooms {
		return false
	}
	now := time.Now()
	here := func(a, b *Session) bool { return now.Sub(a.heard) <= presence && !a.heard.Before(b.joined) }
	all := m.waiting[s.wish()]
	i := slices.IndexFunc(all, func(o *Session) bool { return o != s && here(o, s) && here(s, o) })
	if i < 0 {
		return false
	}
	pair := []*Session{all[i], s}
	if slices.Index(all, s) < i {
		slices.Reverse(pair)
	}
	for _, p := range pair {
		m.dequeue(p)
	}
	m.startRoom(pair)
	return true
}

func (m *Manager) startRoom(group []*Session) {
	var id, seed [8]byte
	rand.Read(id[:])
	rand.Read(seed[:])
	players := make([]room.Player, len(group))
	for i, s := range group {
		players[i] = room.Player{ID: s.ID, Char: s.char, Client: s.client, Name: s.Name}
	}
	r, err := room.New(id, binary.LittleEndian.Uint64(seed[:]), players, m.cfg.Room, m.log, m.metrics)
	if err != nil {
		m.log.Error("cannot create room", "err", err)
		for _, s := range group {
			s.client.Close(room.CloseInternal)
			delete(m.sessions, s.key)
		}
		return
	}
	for i, s := range group {
		s.client = nil
		s.binding.Store(&binding{r, i})
	}
	m.rooms[r] = group
	if first := group[0]; first.inLobby() {
		m.fights[first.Code] = append(m.fights[first.Code], r)
	}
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
	group := m.rooms[r]
	for _, s := range group {
		delete(m.sessions, s.key)
	}
	delete(m.rooms, r)
	if first := group[0]; first.inLobby() {
		if rest := slices.DeleteFunc(m.fights[first.Code], func(o *room.Room) bool { return o == r }); len(rest) > 0 {
			m.fights[first.Code] = rest
		} else {
			delete(m.fights, first.Code)
		}
	}
	m.metrics.Rooms.Add(-1)
	for _, s := range m.queue { // the room goes to those who have waited longest
		if m.seat(s) {
			break
		}
	}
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
	clear(m.waiting)
	m.queued()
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
