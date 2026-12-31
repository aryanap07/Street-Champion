package match

import (
	"bytes"
	"slices"
	"time"

	"streetchampion/internal/proto"
	"streetchampion/internal/room"
	"streetchampion/internal/sim"
)

const (
	// lobbyPresence is how long a silent player stays visible to the others in a lobby.
	lobbyPresence = 3 * time.Second
	// fullWait is how long a full lobby waits for its host before it starts by itself.
	fullWait = 5 * time.Second
)

// lobby is what is known of a private room beyond the players who wait in it.
type lobby struct {
	begin bool      // the host wants to start
	full  time.Time // since when all seats are taken, or zero
}

func (s *Session) inLobby() bool { return s.Lobby && s.Code != "" }

// members returns the players waiting in a private room, oldest first. m.mu is held.
func (m *Manager) members(code string, now time.Time) (out []*Session) {
	for _, s := range m.waiting[wish{code, true}] {
		if now.Sub(s.heard) <= lobbyPresence {
			out = append(out, s)
		}
	}
	return out
}

// Begin starts the match of a lobby if s is its host, the one who has waited longest.
func (m *Manager) Begin(s *Session) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed || s.client == nil || !s.inLobby() {
		return
	}
	s.heard = time.Now()
	if all := m.members(s.Code, s.heard); len(all) > 1 && all[0] == s {
		if m.gather(s.Code) {
			return
		}
		m.lobbies[s.Code].begin = true
	}
	m.gather(s.Code)
}

// gather brings a lobby up to date after anything that concerns it: it starts the match if it is
// time to, and else tells the members what has changed. It reports whether a match has started.
// m.mu is held.
func (m *Manager) gather(code string) bool {
	now := time.Now()
	all := m.members(code, now)
	if len(all) == 0 || m.closed {
		delete(m.lobbies, code)
		return false
	}
	l := m.lobbies[code]
	if l == nil {
		l = new(lobby)
		m.lobbies[code] = l
	}
	seconds := uint8(0)
	switch {
	case len(all) < sim.MaxPlayers:
		l.full = time.Time{}
		l.begin = l.begin && len(all) > 1
	case l.full.IsZero():
		l.full = now
	}
	if !l.full.IsZero() {
		left := fullWait - now.Sub(l.full)
		l.begin = l.begin || left <= 0
		seconds = uint8(max(0, (left+time.Second-1)/time.Second))
	}
	if l.begin && len(m.rooms) < m.cfg.MaxRooms && answered(all) {
		for _, s := range all {
			m.dequeue(s)
		}
		delete(m.lobbies, code)
		m.startRoom(all)
		return true
	}
	state := proto.Lobby{Starting: l.begin, Seconds: seconds, Fighting: m.fighting(code)}
	for _, s := range all {
		state.Members = append(state.Members, proto.LobbyMember{Char: s.char, Name: s.Name})
	}
	for i, s := range all {
		state.You = uint8(i)
		buf := proto.GetBuf()
		buf.B = proto.AppendLobby(buf.B, &state)
		if bytes.Equal(buf.B, s.seen) {
			buf.Release()
			continue
		}
		s.seen = append(s.seen[:0], buf.B...)
		s.client.Send(buf)
	}
	return false
}

// answered reports whether everybody has been heard from since the last of them came, which someone
// who has left cannot do. See pair.
func answered(all []*Session) bool {
	var last time.Time
	for _, s := range all {
		if s.joined.After(last) {
			last = s.joined
		}
	}
	return !slices.ContainsFunc(all, func(s *Session) bool { return s.heard.Before(last) })
}

// fighting counts the players of a private room whose match goes on. m.mu is held.
func (m *Manager) fighting(code string) (n uint8) {
	for _, r := range m.fights[code] {
		if !r.Over() {
			n += uint8(len(m.rooms[r]))
		}
	}
	return min(n, sim.MaxPlayers)
}

// freeSeat makes sure that a newcomer finds a seat, even if somebody who has fallen silent has the
// last one: if that player wakes up again, there would be one too many. Their page is told that the
// connection is gone and asks for a seat again. m.mu is held.
func (m *Manager) freeSeat(code string) {
	var silent *Session
	all := m.waiting[wish{code, true}]
	for _, s := range all {
		if silent == nil || s.heard.Before(silent.heard) {
			silent = s
		}
	}
	if len(all) >= sim.MaxPlayers {
		m.evict(silent, room.CloseInternal)
	}
}

// evict takes a player out of the queue, as when their page has come back on another connection: it
// then joins anew, and must not meet its own shadow in the lobby. m.mu is held.
func (m *Manager) evict(s *Session, why room.CloseReason) {
	if !s.inLobby() || !m.dequeue(s) {
		return
	}
	delete(m.sessions, s.key)
	s.client.Close(why)
	s.client = nil
	m.gather(s.Code)
}
