package match

import (
	"encoding/base64"
	"errors"
	"io"
	"log/slog"
	"testing"
	"testing/synctest"
	"time"

	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
)

type client struct{ closed chan room.CloseReason }

func newClient() *client                   { return &client{make(chan room.CloseReason, 4)} }
func (c *client) Send(b *proto.Buf) bool   { b.Release(); return true }
func (c *client) Close(r room.CloseReason) { c.closed <- r }

func manager(t *testing.T, rooms, queue int) (*Manager, *metrics.Metrics) {
	mt := new(metrics.Metrics)
	return NewManager(t.Context(), Config{MaxRooms: rooms, QueueCap: queue, Room: room.DefaultConfig()},
		slog.New(slog.NewTextHandler(io.Discard, nil)), mt), mt
}

func TestQueueCapacity(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		m, mt := manager(t, 0, 1000) // no rooms, so everybody waits
		for i := range 1000 {
			s, _ := m.NewSession(0)
			if err := m.Enqueue(s, newClient()); err != nil {
				t.Fatalf("player %d: %v", i, err)
			}
		}
		s, _ := m.NewSession(0)
		if err := m.Enqueue(s, newClient()); !errors.Is(err, ErrQueueFull) {
			t.Fatalf("player 1001: %v", err)
		}
		if mt.QueuedPlayers.Load() != 1000 {
			t.Errorf("queue gauge %d", mt.QueuedPlayers.Load())
		}
		if err := m.Shutdown(t.Context()); err != nil {
			t.Fatal(err)
		}
	})
}

func TestPairingRoomLimitAndReuse(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		m, _ := manager(t, 1, 10)
		var s [4]*Session
		var c [4]*client
		for i := range s {
			s[i], _ = m.NewSession(uint8(i % 2))
			c[i] = newClient()
			if err := m.Enqueue(s[i], c[i]); err != nil {
				t.Fatal(err)
			}
		}
		r0, slot0 := s[0].Room()
		r1, slot1 := s[1].Room()
		if r0 == nil || r0 != r1 || slot0 != 0 || slot1 != 1 {
			t.Fatal("the first two players were not paired in order")
		}
		if r, _ := s[2].Room(); r != nil {
			t.Fatal("room limit exceeded")
		}
		m.Leave(t.Context(), s[0], c[0])
		m.Leave(t.Context(), s[1], c[1])
		time.Sleep(32 * time.Second)
		synctest.Wait()
		if r, _ := s[2].Room(); r == nil || len(m.Rooms()) != 1 {
			t.Error("a freed room was not reused for waiting players")
		}
		if err := m.Shutdown(t.Context()); err != nil {
			t.Fatal(err)
		}
		if got := <-c[2].closed; got != room.CloseShutdown {
			t.Errorf("close reason %d", got)
		}
	})
}

func TestTokens(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		m, _ := manager(t, 1, 10)
		a, tokenA := m.NewSession(0)
		b, tokenB := m.NewSession(0)
		if raw, err := base64.RawURLEncoding.DecodeString(tokenA); err != nil || len(raw) != 32 || tokenA == tokenB {
			t.Fatalf("bad token: %d bytes, %v", len(raw), err)
		}
		ca := newClient()
		if err := m.Enqueue(a, ca); err != nil {
			t.Fatal(err)
		}
		if _, err := m.Lookup(tokenA); !errors.Is(err, ErrBadToken) {
			t.Error("a queued player can reattach")
		}
		if err := m.Enqueue(b, newClient()); err != nil {
			t.Fatal(err)
		}
		if s, err := m.Lookup(tokenA); err != nil || s != a {
			t.Fatalf("lookup: %v", err)
		}
		m.Leave(t.Context(), a, ca)
		if err := m.Resume(t.Context(), a, newClient()); err != nil {
			t.Errorf("resume: %v", err)
		}
		for _, bad := range []string{"", "x", "!!!", tokenA + "A", base64.RawURLEncoding.EncodeToString(make([]byte, 32))} {
			if _, err := m.Lookup(bad); !errors.Is(err, ErrBadToken) {
				t.Errorf("token %q accepted", bad)
			}
		}
		if err := m.Shutdown(t.Context()); err != nil {
			t.Fatal(err)
		}
		if _, err := m.Lookup(tokenA); !errors.Is(err, ErrBadToken) {
			t.Error("the token outlived its room")
		}
		s, _ := m.NewSession(0)
		if err := m.Enqueue(s, newClient()); !errors.Is(err, ErrShuttingDown) {
			t.Errorf("enqueue after shutdown: %v", err)
		}
	})
}

func TestLeavingTheQueue(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		m, mt := manager(t, 5, 10)
		s, _ := m.NewSession(0)
		c := newClient()
		_ = m.Enqueue(s, c)
		m.Leave(t.Context(), s, c)
		if mt.QueuedPlayers.Load() != 0 {
			t.Error("still queued")
		}
		s2, _ := m.NewSession(0)
		_ = m.Enqueue(s2, newClient())
		if r, _ := s2.Room(); r != nil {
			t.Error("paired with a player who left")
		}
		_ = m.Shutdown(t.Context())
	})
}
