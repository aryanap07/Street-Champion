package sim

import (
	"math/bits"
	"testing"

	"streetchampion/internal/gamedata"
)

// melee returns a brawl whose first round has just begun, everybody in place.
func melee(t testing.TB, chars ...uint8) State {
	t.Helper()
	s, err := NewMatch(1, chars)
	if err != nil {
		t.Fatal(err)
	}
	return steps(s, int(gamedata.Data.Rules.IntroFrames), FrameInputs{})
}

// brawlInputs is randomInputs for all four seats: mostly attacks and walking about.
func brawlInputs(seed uint64, in FrameInputs) (FrameInputs, uint64) {
	for i := range in.P {
		var v uint64
		seed, v = nextRandom(seed)
		if v%8 != 0 {
			continue
		}
		in.P[i].Buttons = uint8(v>>8) & uint8(v>>16) & BtnMask
		in.P[i].Move = uint8(v >> 24 % uint64(gamedata.MoveCount))
	}
	return in, seed
}

// attack puts a fighter one frame before a move's first active one.
func attack(s *State, i int, x int32, facing int8, m uint8) {
	p := &s.P[i]
	p.X, p.Facing = x*px, facing
	p.Action, p.Move, p.ActionFrame, p.Contact = ActMove, m, moveOf(p.Char, m).Startup-1, ContactNone
}

func TestPlayerCount(t *testing.T) {
	for n := range 6 {
		if _, err := NewMatch(1, make([]uint8, n)); (err == nil) != (n >= 2 && n <= MaxPlayers) {
			t.Errorf("%d players: %v", n, err)
		}
	}
}

// Whatever players do, a brawl keeps its promises, and it ends.
func TestBrawlInvariants(t *testing.T) {
	for n := 3; n <= MaxPlayers; n++ {
		f := &gamedata.Data.Rules.Formats[n]
		falls, techs, safe, draws := 0, 0, 0, 0
		for seed := range uint64(60) {
			s, _ := NewMatch(seed, []uint8{uint8(seed & 1), uint8(seed >> 1 & 1), uint8(seed >> 2 & 1), 1}[:n])
			var in FrameInputs
			r := seed + 1000
			for s.Phase != PhaseMatchEnd {
				if s.Frame > 60*60*15 {
					t.Fatal("the match does not end")
				}
				was := s
				in, r = brawlInputs(r, in)
				in.Forfeit = 0
				if seed%5 == 0 && s.Frame%997 == 0 {
					in.Forfeit = uint8(r >> 40 & 15)
				}
				s = Step(s, in)
				wins := 0
				for i := range s.P {
					p, q := &s.P[i], &was.P[i]
					if i >= n {
						if *p != (Player{}) {
							t.Fatal("an empty seat is used")
						}
						continue
					}
					wins += int(p.Wins)
					w := character(p).PushHalfWidth
					if p.X < f.Left+w || p.X > f.Right-w || p.Y < 0 || p.Health < 0 || p.Health > character(p).Health {
						t.Fatalf("player %d is out of bounds: %+v", i, *p)
					}
					if s.Round == was.Round && (p.Health > q.Health || q.Safe > 1 && p.Health != q.Health && in.Forfeit == 0 && p.PrevMove == q.PrevMove && q.BufTimer == 0) {
						t.Fatalf("player %d: %+v became %+v", i, *q, *p)
					}
					if s.Phase == PhaseFight && (p.Action == ActThrowHold || p.Action == ActGrabbed) {
						o := &s.P[p.Other]
						if int(p.Other) == i || int(o.Other) != i || o.Action+p.Action != ActThrowHold+ActGrabbed {
							t.Fatalf("a hold with one side: %+v", s.P)
						}
					}
					if p.Action == ActKnockdown && q.Hits > 0 && q.Y == 0 && !out(p) {
						falls++
					}
					if p.Action == ActThrowTech {
						techs++
					}
					if p.Safe > 0 {
						safe++
					}
				}
				if s.Phase == PhaseFight && bits.OnesCount8(standing(&s)) < 2 {
					t.Fatal("the round goes on without rivals")
				}
				if s.Phase == PhaseRoundEnd && was.Phase != PhaseRoundEnd && bits.OnesCount8(s.RoundResult) > 1 {
					draws++
				}
				if wins > int(s.Round) {
					t.Fatalf("%d wins in %d rounds", wins, s.Round)
				}
			}
			top := uint8(0)
			for _, p := range s.P {
				top = max(top, p.Wins)
			}
			for i, p := range s.P[:n] {
				if (s.MatchResult>>i&1 == 1) != (p.Wins == top) {
					t.Fatalf("result %b with wins %+v", s.MatchResult, s.P)
				}
			}
		}
		if falls == 0 || techs == 0 || safe == 0 {
			t.Errorf("%d players: too little happened: %d falls, %d broken throws, %d safe frames, %d draws", n, falls, techs, safe, draws)
		}
	}
}

// Seats are only numbers: the same fighters in the same places in another order fight the same fight.
func TestBrawlDoesNotFavourASeat(t *testing.T) {
	for n := 3; n <= MaxPlayers; n++ {
		for seed := range uint64(40) {
			turn := func(i int) int { return (i + 1 + int(seed%2)) % n } // another seat for each
			a := melee(t, []uint8{0, 1, 1, 0}[:n]...)
			b := a
			for i := range n {
				b.P[turn(i)] = a.P[i]
			}
			r := seed
			var in FrameInputs
			for f := range 1500 {
				in, r = brawlInputs(r, in)
				other := in
				for i := range n {
					other.P[turn(i)] = in.P[i]
				}
				a, b = Step(a, in), Step(b, other)
				if a.Phase != PhaseFight || b.Phase != PhaseFight {
					break
				}
				for i := range n {
					p, q := a.P[i], b.P[turn(i)]
					if p.Action == ActThrowHold || p.Action == ActGrabbed {
						p.Other = uint8(turn(int(p.Other)))
					} else {
						p.Other, q.Other = 0, 0
					}
					if p != q {
						t.Fatalf("%d players, seed %d, frame %d: player %d\n%+v\n%+v", n, seed, f, i, p, q)
					}
				}
			}
		}
	}
}

// The winner of a round starts the next in the middle, the others by lot, and nobody shares a place.
func TestBrawlPlaces(t *testing.T) {
	for n := 3; n <= MaxPlayers; n++ {
		start := gamedata.Data.Rules.Formats[n].StartX
		var outside [MaxPlayers]int
		const fights = 2000
		for seed := range uint64(fights) {
			s, err := NewMatch(seed, make([]uint8, n))
			if err != nil {
				t.Fatal(err)
			}
			taken := map[int32]bool{}
			for i := range n {
				taken[s.P[i].X] = true
				if s.P[i].X == start[0] || s.P[i].X == start[n-1] {
					outside[i]++
				}
			}
			if len(taken) != n {
				t.Fatalf("seed %d: %d fighters in %d places", seed, n, len(taken))
			}
			w := int(seed) % n
			s.P[w].Wins = 1
			startRound(&s, 2)
			if x := s.P[w].X; x == start[0] || x == start[n-1] {
				t.Fatalf("seed %d: the winner starts outside", seed)
			}
		}
		for i, got := range outside[:n] {
			if want := fights * 2 / n; got < want*9/10 || got > want*11/10 {
				t.Errorf("%d players: seat %d started outside %d times, want about %d", n, i, got, want)
			}
		}
	}
}

func TestBrawlFacing(t *testing.T) {
	s := melee(t, ossa, ossa, ossa)
	s.P[0].X, s.P[1].X, s.P[2].X = 270*px, 400*px, 530*px
	s.P[1].Facing = 1
	left, right := FrameInputs{}, FrameInputs{}
	left.P[1], right.P[1] = hold(BtnLeft|BtnBlock), hold(BtnRight|BtnBlock)
	if s = Step(s, FrameInputs{}); s.P[1].Facing != 1 {
		t.Error("turned although somebody is in front")
	}
	if s = Step(s, left); s.P[1].Facing != -1 || s.P[1].Action != ActBlock {
		t.Error("holding a direction does not turn")
	}
	if s = Step(s, FrameInputs{}); s.P[1].Facing != -1 {
		t.Error("did not keep the side that was chosen")
	}
	s.P[0].Health = 0
	if s = Step(s, FrameInputs{}); s.P[1].Facing != 1 {
		t.Error("still faces someone who is out")
	}
}

func TestBrawlStrikesEverybodyInReach(t *testing.T) {
	s := melee(t, ossa, ossa, ossa)
	attack(&s, 0, 300, 1, hk)
	s.P[1].X, s.P[2].X = 345*px, 350*px
	s.P[2].Action, s.P[2].Facing = ActBlock, -1
	in := FrameInputs{}
	in.P[2] = hold(BtnBlock | BtnLeft)
	s = Step(s, in)
	if s.P[1].Action != ActHitstun || s.P[2].Action != ActBlockstun || s.P[0].Contact != ContactHit {
		t.Errorf("%+v", s.P)
	}
}

// Two blows from both sides at once count both and push neither way.
func TestBrawlBlowsFromBothSides(t *testing.T) {
	s := melee(t, ossa, ossa, ossa)
	attack(&s, 0, 360, 1, lp)
	attack(&s, 2, 440, -1, lp)
	s.P[1].X = 400 * px
	full := s.P[1].Health
	s = Step(s, FrameInputs{})
	if lost := full - s.P[1].Health; lost != 2*moveOf(ossa, lp).Damage || s.P[1].VX != 0 || s.P[1].Hits != 2 {
		t.Errorf("lost %d: %+v", lost, s.P[1])
	}
}

func TestBrawlComboLimit(t *testing.T) {
	r := &gamedata.Data.Rules
	s := melee(t, ossa, ossa, ossa)
	s.P[1].Action, s.P[1].Stun, s.P[1].Hits = ActHitstun, 9, r.ComboLimit-1
	attack(&s, 0, 360, 1, lp)
	s.P[1].X, s.P[2].X = 400*px, 560*px
	s = Step(s, FrameInputs{})
	if s.P[1].Action != ActKnockdown || s.P[1].Stun != r.AirHitKnockdown {
		t.Fatalf("not knocked down: %+v", s.P[1])
	}
	s, _ = framesUntil(t, s, 100, FrameInputs{}, func(s *State) bool { return s.P[1].Action != ActKnockdown })
	if s.P[1].Safe != r.SafeFrames || s.P[1].Hits != 0 {
		t.Fatalf("got up with %+v", s.P[1])
	}
	full := s.P[1].Health
	attack(&s, 0, 360, 1, lp)
	s.P[1].X = 400 * px
	hit := Step(s, FrameInputs{})
	if hit.P[1].Health != full {
		t.Error("hit while safe")
	}
	in := FrameInputs{}
	in.P[1] = press(lk)
	if s = Step(s, in); s.P[1].Safe != 0 {
		t.Error("safe while attacking")
	}
}

func TestBrawlGrabs(t *testing.T) {
	t.Run("nearest", func(t *testing.T) {
		s := melee(t, brug, ossa, brug)
		attack(&s, 0, 364, 1, throw)
		s.P[1].X = 400 * px
		attack(&s, 2, 438, -1, throw)
		s = Step(s, FrameInputs{})
		if s.P[0].Action != ActThrowHold || s.P[1].Action != ActGrabbed || s.P[2].Action != ActMove || s.P[0].Other != 1 || s.P[1].Other != 0 {
			t.Errorf("%+v", s.P)
		}
		full := s.P[1].Health
		s = steps(s, int(gamedata.Data.Rules.ThrowTechWindow), FrameInputs{})
		if s.P[1].Health != full-moveOf(brug, throw).Damage || s.P[1].Action != ActKnockdown {
			t.Errorf("not thrown: %+v", s.P[1])
		}
	})
	t.Run("whoever is caught catches nobody", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa)
		attack(&s, 0, 340, 1, throw)
		attack(&s, 1, 371, 1, throw)
		s.P[2].X = 402 * px
		s = Step(s, FrameInputs{})
		if s.P[0].Action != ActThrowHold || s.P[1].Action != ActGrabbed || s.P[2].Action == ActGrabbed {
			t.Errorf("%+v", s.P)
		}
	})
	t.Run("a third one's blow comes first", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa)
		attack(&s, 0, 370, 1, throw)
		s.P[1].X = 401 * px
		attack(&s, 2, 440, -1, lp)
		s = Step(s, FrameInputs{})
		if s.P[0].Action == ActThrowHold || s.P[1].Action != ActHitstun {
			t.Errorf("%+v", s.P)
		}
	})
	t.Run("forfeit while held", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa)
		attack(&s, 0, 370, 1, throw)
		s.P[1].X, s.P[2].X = 401*px, 560*px
		s = Step(s, FrameInputs{})
		if s = Step(s, FrameInputs{Forfeit: 2}); s.Phase != PhaseFight || s.P[1].Health != 0 {
			t.Fatalf("%+v", s)
		}
		if s = steps(s, 3, FrameInputs{}); s.P[0].Action != ActIdle {
			t.Errorf("the holder is stuck: %+v", s.P[0])
		}
	})
}

func TestBrawlRoundEnds(t *testing.T) {
	r := &gamedata.Data.Rules
	lay := func(s *State, who ...int) {
		for _, i := range who {
			s.P[i].Health = 0
			fall(&s.P[i])
		}
	}
	t.Run("last one standing", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa, ossa)
		lay(&s, 0, 3)
		if s = steps(s, 60, FrameInputs{}); s.Phase != PhaseFight || s.P[0].Action != ActKnockdown || s.P[0].Y != 0 {
			t.Fatalf("%+v", s)
		}
		attack(&s, 2, 400, 1, lp)
		s.P[1].X, s.P[1].Health = 440*px, 1
		if s = Step(s, FrameInputs{}); s.Phase != PhaseRoundEnd || s.RoundResult != 4 || s.P[2].Wins != 1 {
			t.Errorf("%+v", s)
		}
	})
	t.Run("the last two fall together", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa)
		lay(&s, 1)
		attack(&s, 0, 380, 1, lp)
		attack(&s, 2, 420, -1, lp)
		s.P[0].Health, s.P[2].Health = 1, 1
		if s = Step(s, FrameInputs{}); s.RoundResult != 5 || s.P[0].Wins+s.P[2].Wins != 0 {
			t.Errorf("result %b", s.RoundResult)
		}
	})
	t.Run("time up", func(t *testing.T) {
		s := melee(t, ossa, brug, ossa, brug)
		s.RoundTimer = 1
		s.P[0].Health--
		s.P[1].Health--
		s.P[3].Health -= 2
		if e := Step(s, FrameInputs{}); e.RoundResult != 4 || e.P[2].Wins != 1 {
			t.Errorf("result %b", e.RoundResult)
		}
		s.P[2].Health -= 5
		if e := Step(s, FrameInputs{}); e.RoundResult != 2 { // one point is a smaller share of Brug's health
			t.Errorf("result %b", e.RoundResult)
		}
		s.P[2].Health = s.P[0].Health
		s.P[1].Health -= 50
		if e := Step(s, FrameInputs{}); e.RoundResult != 5 || e.P[0].Wins != 0 {
			t.Errorf("result %b", e.RoundResult)
		}
	})
	t.Run("forfeits", func(t *testing.T) {
		s := melee(t, ossa, ossa, ossa)
		if s = Step(s, FrameInputs{Forfeit: 1}); s.Phase != PhaseFight {
			t.Fatal("one of three ended the round")
		}
		if s = Step(s, FrameInputs{Forfeit: 1}); s.Phase != PhaseFight { // a second ruling changes nothing
			t.Fatal("ended by someone who was out")
		}
		if s = Step(s, FrameInputs{Forfeit: 4}); s.RoundResult != 2 {
			t.Errorf("result %b", s.RoundResult)
		}
		if s = steps(s, int(r.RoundEndFrames), FrameInputs{}); s.P[0].Health == 0 || s.Round != 2 {
			t.Error("those who were out are not back")
		}
	})
}
