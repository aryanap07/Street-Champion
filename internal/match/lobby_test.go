package match

import (
	"errors"
	"testing"
	"testing/synctest"
	"time"

	"streetchampion/internal/room"
)

type guest struct {
	*Session
	c     *client
	token string
	away  bool
}

type party struct {
	*Manager
	t   *testing.T
	all []*guest
}

func (p *party) join(name string) *guest {
	p.t.Helper()
	g := &guest{c: newClient()}
	g.Session, g.token = p.NewSession(0)
	g.Name, g.Code, g.Lobby = name, "BCDF", true
	if err := p.Enqueue(g.Session, g.c); err != nil {
		p.t.Fatal(err)
	}
	p.all = append(p.all, g)
	return g
}

// pass lets time go by while everybody who is there pings twice a second.
func (p *party) pass(d time.Duration) {
	for end := time.Now().Add(d); time.Now().Before(end); {
		time.Sleep(500 * time.Millisecond)
		for _, g := range p.all {
			if !g.away {
				p.Present(g.Session)
			}
		}
	}
	synctest.Wait()
}

func (g *guest) sees(t *testing.T, you int, names ...string) {
	t.Helper()
	l := g.c.lobby
	ok := int(l.You) == you && len(l.Members) == len(names)
	for i := range names {
		ok = ok && l.Members[i].Name == names[i]
	}
	if !ok {
		t.Errorf("%s sees %+v, want place %d of %v", g.Name, l, you, names)
	}
}

func gathering(t *testing.T, rooms int, body func(t *testing.T, p *party)) {
	synctest.Test(t, func(t *testing.T) {
		m, _ := manager(t, rooms, 20)
		body(t, &party{Manager: m, t: t})
		if err := m.Shutdown(t.Context()); err != nil {
			t.Fatal(err)
		}
	})
}

func TestLobbyStartsWhenTheHostSays(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a := p.join("A")
		p.Begin(a.Session) // alone: nothing to start
		p.pass(2 * time.Second)
		b, c := p.join("B"), p.join("C")
		p.pass(30 * time.Second)
		if len(p.Rooms()) != 0 {
			t.Fatal("started without the host")
		}
		a.sees(t, 0, "A", "B", "C")
		c.sees(t, 2, "A", "B", "C")
		if a.c.told > 6 {
			t.Errorf("told %d times about 3 arrivals", a.c.told)
		}
		p.Begin(b.Session)
		p.pass(time.Second)
		if len(p.Rooms()) != 0 {
			t.Fatal("a guest started the match")
		}
		p.Begin(a.Session)
		for i, g := range []*guest{a, b, c} {
			if r, slot := g.Room(); r == nil || slot != i || r != p.Rooms()[0] {
				t.Errorf("player %d has no seat", i)
			}
		}
		p.Begin(a.Session) // a second press
		d := p.join("D")
		d.sees(t, 0, "D")
		if d.c.lobby.Fighting != 3 {
			t.Errorf("%d are said to fight", d.c.lobby.Fighting)
		}
	})
}

func TestFullLobbyStartsByItself(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		for _, n := range []string{"A", "B", "C", "D"} {
			p.join(n)
		}
		s, _ := p.NewSession(0)
		s.Code, s.Lobby = "BCDF", true
		if err := p.Enqueue(s, newClient()); !errors.Is(err, ErrRoomFull) {
			t.Errorf("a fifth player: %v", err)
		}
		p.pass(3 * time.Second)
		if n := p.all[2].c.lobby.Seconds; n != 2 || len(p.Rooms()) != 0 {
			t.Fatalf("%d seconds left after 3 of 5", n)
		}
		// Someone leaves, so the clock stops; with the next one it starts afresh.
		p.Leave(t.Context(), p.all[1].Session, p.all[1].c, false)
		p.all[1].away = true
		p.pass(6 * time.Second)
		p.all[3].sees(t, 2, "A", "C", "D")
		if p.all[3].c.lobby.Seconds != 0 || len(p.Rooms()) != 0 {
			t.Fatal("counts on with a free seat")
		}
		p.join("E")
		p.pass(4 * time.Second)
		if len(p.Rooms()) != 0 {
			t.Fatal("started too soon")
		}
		p.pass(2 * time.Second)
		if r, slot := p.all[4].Room(); r == nil || slot != 3 {
			t.Error("a full lobby did not start")
		}
	})
}

// A host whose phone sleeps loses the room to the next one, and nobody fights a player who is gone.
func TestLobbyWithoutItsHost(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a, b, c := p.join("A"), p.join("B"), p.join("C")
		p.pass(time.Second)
		a.away = true
		p.pass(4 * time.Second)
		b.sees(t, 0, "B", "C")
		p.Begin(b.Session)
		p.pass(500 * time.Millisecond)
		if r, _ := a.Room(); r != nil {
			t.Error("the absent player got a seat")
		}
		if rb, sb := b.Room(); rb == nil || sb != 0 {
			t.Error("the next one could not start")
		}
		if rc, sc := c.Room(); rc == nil || sc != 1 {
			t.Error("the third got no seat")
		}
	})
}

// The host asks to start just as someone has vanished without a word.
func TestLobbyWaitsForAnAnswer(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a, b := p.join("A"), p.join("B")
		p.pass(time.Second)
		b.away = true
		time.Sleep(100 * time.Millisecond)
		c := p.join("C") // since then nothing was heard from B
		p.Present(a.Session)
		p.Begin(a.Session)
		if len(p.Rooms()) != 0 {
			t.Fatal("started with a player who may be gone")
		}
		if !c.c.lobby.Starting {
			t.Error("the others are not told")
		}
		p.pass(4 * time.Second)
		if r, _ := c.Room(); r == nil {
			t.Error("not started once B was given up")
		}
		if r, _ := b.Room(); r != nil {
			t.Error("B got a seat")
		}
	})
}

// A page that comes back brings its old token first. Its shadow must leave the lobby.
func TestLobbyReturn(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a, b := p.join("A"), p.join("B")
		p.pass(time.Second)
		if _, err := p.Lookup(b.token); !errors.Is(err, ErrBadToken) {
			t.Fatal(err)
		}
		b.away = true
		if got := <-b.c.closed; got != room.CloseReplaced {
			t.Errorf("closed for reason %d", got)
		}
		a.sees(t, 0, "A")
		p.join("B")
		p.Leave(t.Context(), b.Session, b.c, false) // the old connection's end comes late
		p.pass(time.Second)
		a.sees(t, 0, "A", "B")
	})
}

// The seat of somebody who has fallen silent goes to a newcomer who needs it. There are never five.
func TestLobbySeatOfASleeper(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a, b, c := p.join("A"), p.join("B"), p.join("C")
		c.away = true
		p.pass(4 * time.Second)
		a.sees(t, 0, "A", "B")
		d := p.join("D")
		d.sees(t, 2, "A", "B", "D") // there is room for both: the sleeper keeps the seat
		c.away = false
		p.pass(time.Second)
		a.sees(t, 0, "A", "B", "C", "D")

		c.away = true
		p.pass(3500 * time.Millisecond)
		a.sees(t, 0, "A", "B", "D")
		e := p.join("E")
		if got := <-c.c.closed; got != room.CloseInternal { // upon which the page asks for a seat again
			t.Errorf("closed for reason %d", got)
		}
		p.Present(c.Session) // a ping that was on its way
		p.pass(500 * time.Millisecond)
		e.sees(t, 3, "A", "B", "D", "E")
		b.sees(t, 1, "A", "B", "D", "E")
		late, _ := p.NewSession(0)
		late.Code, late.Lobby = "BCDF", true
		if err := p.Enqueue(late, newClient()); !errors.Is(err, ErrRoomFull) {
			t.Errorf("a fifth: %v", err)
		}
	})
}

func TestLobbyWaitsForAFreeRoom(t *testing.T) {
	gathering(t, 0, func(t *testing.T, p *party) {
		a := p.join("A")
		b := p.join("B")
		p.pass(time.Second)
		p.Begin(a.Session)
		p.pass(time.Second)
		if !b.c.lobby.Starting {
			t.Error("the wish to start is lost")
		}
		p.cfg.MaxRooms = 1
		p.pass(time.Second)
		if r, _ := b.Room(); r == nil {
			t.Error("not started when a room was free")
		}
	})
}

// Clients that do not know lobbies are paired as before, and never with those who do.
func TestLobbyAndOldClients(t *testing.T) {
	gathering(t, 5, func(t *testing.T, p *party) {
		a := p.join("A")
		old := make([]*Session, 2)
		for i := range old {
			old[i], _ = p.NewSession(0)
			old[i].Code = "BCDF"
			if err := p.Enqueue(old[i], newClient()); err != nil {
				t.Fatal(err)
			}
		}
		p.Present(old[0])
		p.Present(old[1])
		if r, _ := old[0].Room(); r == nil {
			t.Error("two old clients were not paired")
		}
		if r, _ := a.Room(); r != nil {
			t.Error("a lobby was raided")
		}
	})
}
