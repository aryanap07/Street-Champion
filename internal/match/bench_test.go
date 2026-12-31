package match

import (
	"fmt"
	"io"
	"log/slog"
	"testing"
	"time"

	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/room"
)

type nullClient struct{}

func (nullClient) Send(b *proto.Buf) bool { b.Release(); return true }
func (nullClient) Close(room.CloseReason) {}

func BenchmarkPresence(b *testing.B) {
	m := NewManager(b.Context(), Config{MaxRooms: 500, QueueCap: 1000, Room: room.DefaultConfig()}, slog.New(slog.NewTextHandler(io.Discard, nil)), new(metrics.Metrics))
	var all []*Session
	for i := range 1500 {
		s, _ := m.NewSession(0)
		s.Code, s.Lobby = fmt.Sprintf("%04d", i/3), true
		if i >= 1000 {
			s.Code = fmt.Sprintf("X%03d", (i-1000)/2)
		}
		s.heard, s.joined, s.client = time.Now().Add(time.Hour), time.Now(), nullClient{}
		if i < 999 {
			m.mu.Lock()
			m.queue = append(m.queue, s)
			m.waiting[s.wish()] = append(m.waiting[s.wish()], s)
			m.mu.Unlock()
			all = append(all, s)
		}
	}
	for i := range 500 {
		r := new(room.Room)
		code := fmt.Sprintf("X%03d", i)
		m.rooms[r], m.fights[code] = []*Session{{Code: code, Lobby: true}, {}}, []*room.Room{r}
	}
	i := 0
	for b.Loop() {
		m.Present(all[i%len(all)])
		i++
	}
}
