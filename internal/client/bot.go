package client

import (
	"hash/fnv"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/sim"
)

// NewBot returns an input source that walks in and attacks. Its choices depend only on the
// seed and on what it is asked, so different players behave differently but repeatably.
func NewBot(seed string) func(s *sim.State, slot int, frame uint32) sim.Input {
	h := fnv.New64a()
	_, _ = h.Write([]byte(seed))
	base := h.Sum64()
	return func(s *sim.State, slot int, frame uint32) sim.Input {
		me := &s.P[slot]
		other := nearest(s, slot)
		// One decision per 12 frames; the move is released halfway so it can be pressed again.
		v := mix(base + uint64(frame/12))
		toward, away := sim.BtnRight, sim.BtnLeft
		if other.X < me.X {
			toward, away = away, toward
		}
		if gap := max(other.X-me.X, me.X-other.X); gap > 70*gamedata.Sub {
			if v%16 == 0 {
				return sim.Input{Buttons: toward | sim.BtnUp}
			}
			return sim.Input{Buttons: toward}
		}
		var in sim.Input
		switch v % 10 {
		case 0:
			in.Buttons = sim.BtnBlock
		case 1:
			in.Buttons = sim.BtnBlock | sim.BtnDown
		case 2:
			in.Buttons = away
		case 3:
			in.Buttons = toward
		default:
			if frame%12 < 6 {
				in.Move = 1 + uint8(v>>8%uint64(gamedata.MoveCount-1))
			}
		}
		return in
	}
}

// nearest is the closest rival who is not knocked out.
func nearest(s *sim.State, slot int) *sim.Player {
	best := &s.P[(slot+1)%int(s.N)]
	for d := 2; d < int(s.N); d++ {
		o := &s.P[(slot+d)%int(s.N)]
		far := func(p *sim.Player) int32 { return max(p.X-s.P[slot].X, s.P[slot].X-p.X) }
		if o.Health > 0 && (best.Health <= 0 || far(o) < far(best)) {
			best = o
		}
	}
	return best
}

func mix(z uint64) uint64 {
	z += 0x9e3779b97f4a7c15
	z = (z ^ z>>30) * 0xbf58476d1ce4e5b9
	z = (z ^ z>>27) * 0x94d049bb133111eb
	return z ^ z>>31
}
