package sim

import (
	"testing"

	"streetchampion/internal/gamedata"
)

const (
	ossa = uint8(0)
	brug = uint8(1)
	px   = gamedata.Sub

	lp    = gamedata.MoveLightPunch
	hp    = gamedata.MoveHeavyPunch
	lk    = gamedata.MoveLightKick
	hk    = gamedata.MoveHeavyKick
	throw = gamedata.MoveThrow
)

// fight returns a state at the first fight frame with the fighters gap pixels apart.
func fight(t testing.TB, c0, c1 uint8, gap int32) State {
	t.Helper()
	s, err := NewMatch(1, []uint8{c0, c1})
	if err != nil {
		t.Fatal(err)
	}
	s.Phase, s.PhaseTimer = PhaseFight, 0
	s.P[0].X = 300 * px
	s.P[1].X = (300 + gap) * px
	return s
}

func both(a, b Input) FrameInputs     { return FrameInputs{P: [MaxPlayers]Input{a, b}} }
func press(m uint8) Input             { return Input{Move: m} }
func hold(b uint8) Input              { return Input{Buttons: b} }
func moveOf(c, m uint8) gamedata.Move { return gamedata.Data.Characters[c].Moves[m] }

// steps simulates n frames of constant input.
func steps(s State, n int, in FrameInputs) State {
	for range n {
		s = Step(s, in)
	}
	return s
}

// framesUntil counts steps until cond holds, failing after limit.
func framesUntil(t *testing.T, s State, limit int, in FrameInputs, cond func(*State) bool) (State, int) {
	t.Helper()
	for n := 1; n <= limit; n++ {
		if s = Step(s, in); cond(&s) {
			return s, n
		}
	}
	t.Fatalf("condition not reached within %d frames: %+v", limit, s)
	return s, 0
}

func TestHitDetection(t *testing.T) {
	tests := []struct {
		name     string
		attacker uint8
		move     uint8
		gap      int32 // px between origins
		defender Input
		want     uint8
	}{
		// Ossa's light punch ends 50 px out; a standing hurtbox starts 15 px from the origin.
		{"light punch in range", ossa, lp, 64, Input{}, ContactHit},
		{"boxes that only touch do not hit", ossa, lp, 65, Input{}, ContactNone},
		{"light punch out of range", ossa, lp, 90, Input{}, ContactNone},
		{"light punch passes over a crouch", ossa, lp, 50, hold(BtnDown), ContactNone},
		{"heavy punch hits a crouch", ossa, hp, 50, hold(BtnDown), ContactHit},
		{"heavy punch reaches further", ossa, hp, 80, Input{}, ContactHit},
		{"light kick", ossa, lk, 60, Input{}, ContactHit},
		{"heavy kick", ossa, hk, 80, Input{}, ContactHit},
		{"second character", brug, hk, 70, Input{}, ContactHit},
		{"second character out of range", brug, lp, 80, Input{}, ContactNone},
	}
	for _, tt := range tests {
		for _, swapped := range []bool{false, true} {
			name := tt.name
			if swapped {
				name += " (mirrored)"
			}
			t.Run(name, func(t *testing.T) {
				m := moveOf(tt.attacker, tt.move)
				a, d := 0, 1
				s := fight(t, tt.attacker, ossa, tt.gap)
				if swapped {
					a, d = 1, 0
					s = fight(t, ossa, tt.attacker, tt.gap)
				}
				var in FrameInputs
				in.P[a], in.P[d] = press(tt.move), tt.defender
				full := s.P[d].Health
				// The press frame and every other startup frame must not hit.
				s = steps(s, int(m.Startup), in)
				if s.P[a].Contact != ContactNone || s.P[d].Health != full {
					t.Fatalf("contact during startup")
				}
				s = Step(s, in)
				if tt.want == ContactHit && (s.P[a].Contact != ContactHit || s.P[d].Action != ActHitstun) {
					t.Fatalf("no hit on the first active frame: %+v", s.P)
				}
				s = steps(s, int(m.Active+m.Recovery), in)
				if s.P[a].Contact != tt.want && s.P[a].Action == ActMove {
					t.Errorf("contact = %d, want %d", s.P[a].Contact, tt.want)
				}
				lost := full - s.P[d].Health
				if tt.want == ContactHit && (lost < m.Damage || lost > m.Damage+m.DamageSpread) {
					t.Errorf("damage %d, want %d..%d exactly once", lost, m.Damage, m.Damage+m.DamageSpread)
				}
				if tt.want == ContactNone && lost != 0 {
					t.Errorf("whiff dealt %d damage", lost)
				}
			})
		}
	}
}

func TestBlocking(t *testing.T) {
	stand, crouch := hold(BtnBlock), hold(BtnBlock|BtnDown)
	tests := []struct {
		name     string
		attacker uint8
		move     uint8
		air      bool
		behind   bool
		defend   Input
		blocked  bool
	}{
		{"standing block stops a mid", ossa, hp, false, false, stand, true},
		{"crouching block stops a mid", ossa, hp, false, false, crouch, true},
		{"standing block loses to a low", ossa, lk, false, false, stand, false},
		{"crouching block stops a low", ossa, lk, false, false, crouch, true},
		{"standing block stops a high", brug, hp, false, false, stand, true},
		{"crouching block loses to a high", brug, hp, false, false, crouch, false},
		{"air attack must be blocked standing", ossa, hk, true, false, crouch, false},
		{"standing block stops an air attack", ossa, hk, true, false, stand, true},
		{"no block from behind", ossa, hp, false, true, stand, false},
		{"not holding block", ossa, hp, false, false, Input{}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := fight(t, tt.attacker, brug, 60)
			s = Step(s, both(Input{}, tt.defend)) // enter the stance
			if tt.behind {
				s.P[1].Facing = 1
			}
			m := moveOf(tt.attacker, tt.move)
			// Place the attacker directly on the last startup frame.
			s.P[0].Action, s.P[0].Move, s.P[0].ActionFrame = ActMove, tt.move, m.Startup-1
			if tt.air {
				s.P[0].Y = 20 * px
			}
			full := s.P[1].Health
			in := both(Input{}, tt.defend)
			if tt.behind {
				// Turning is part of being free to act, so test the rule directly.
				s.P[0].ActionFrame++
				resolveAttacks(&s)
			} else {
				s = Step(s, in)
			}
			wantAct, wantContact := ActHitstun, ContactHit
			if tt.blocked {
				wantAct, wantContact = ActBlockstun, ContactBlocked
			}
			if s.P[1].Action != wantAct || s.P[0].Contact != wantContact {
				t.Fatalf("action %d contact %d, want %d and %d", s.P[1].Action, s.P[0].Contact, wantAct, wantContact)
			}
			want := m.Damage
			if tt.blocked {
				want = m.Damage * gamedata.Data.Rules.BlockDamagePercent / 100
			}
			if lost := full - s.P[1].Health; lost != want || lost == 0 {
				t.Errorf("lost %d health, want %d, blocked = %v", lost, want, tt.blocked)
			}
		})
	}
}

func TestBlockDamageNeverEndsTheRound(t *testing.T) {
	m := moveOf(brug, hp)
	for _, health := range []int32{1, 2, m.Damage} {
		s := fight(t, brug, ossa, 50)
		s = Step(s, both(Input{}, hold(BtnBlock)))
		s.P[1].Health = health
		s = steps(s, int(m.Startup)+1, both(press(hp), hold(BtnBlock)))
		want := max(1, health-m.Damage*gamedata.Data.Rules.BlockDamagePercent/100)
		if s.P[1].Action != ActBlockstun || s.Phase != PhaseFight || s.P[1].Health != want {
			t.Errorf("with %d health: action %d, phase %d, health %d, want %d", health, s.P[1].Action, s.Phase, s.P[1].Health, want)
		}
	}
}

// Every blow of a kind takes the same health: luck decides nothing.
func TestDamageIsFixed(t *testing.T) {
	for i := range gamedata.Data.Characters {
		for id := gamedata.MoveNone + 1; id < gamedata.MoveCount; id++ {
			if m := moveOf(uint8(i), id); m.DamageSpread != 0 {
				t.Errorf("%s/%s: damage varies by %d", gamedata.Data.Characters[i].ID, gamedata.MoveName(id), m.DamageSpread)
			}
		}
	}
}

func TestTimeOutComparesShares(t *testing.T) {
	full := [2]int32{gamedata.Data.Characters[ossa].Health, gamedata.Data.Characters[brug].Health}
	for _, tt := range []struct {
		name string
		h    [2]int32
		want uint8
	}{
		{"both untouched", full, ResultDraw},
		{"both at half", [2]int32{full[0] / 2, full[1] / 2}, ResultDraw},
		{"fewer points but a larger share", [2]int32{full[0], full[1] - 1}, ResultP1},
		{"a smaller share", [2]int32{full[0] - 1, full[1]}, ResultP2},
	} {
		for _, swapped := range []bool{false, true} {
			s, want := fight(t, ossa, brug, 300), tt.want
			s.RoundTimer, s.P[0].Health, s.P[1].Health = 1, tt.h[0], tt.h[1]
			if swapped {
				s = fight(t, brug, ossa, 300)
				s.RoundTimer, s.P[0].Health, s.P[1].Health = 1, tt.h[1], tt.h[0]
				if want != ResultDraw {
					want ^= ResultDraw
				}
			}
			if s = Step(s, FrameInputs{}); s.RoundResult != want {
				t.Errorf("%s, swapped %v: result %d, want %d", tt.name, swapped, s.RoundResult, want)
			}
		}
	}
}

// A fighter hit on frame H must act again on exactly H+stun, and the attacker on exactly
// press+startup+active+recovery.
func TestStunTiming(t *testing.T) {
	for c := range uint8(2) {
		for _, id := range []uint8{lp, hp, lk, hk} {
			for _, blocked := range []bool{false, true} {
				name := gamedata.Data.Characters[c].ID + "/" + gamedata.MoveName(id)
				want := moveOf(c, id).Hitstun
				guard, act := Input{}, ActHitstun
				if blocked {
					name += "/block"
					want, act = moveOf(c, id).Blockstun, ActBlockstun
					guard = hold(BtnBlock)
					if moveOf(c, id).Guard == gamedata.GuardLow {
						guard = hold(BtnBlock | BtnDown)
					}
				}
				t.Run(name, func(t *testing.T) {
					m := moveOf(c, id)
					s := fight(t, c, ossa, 50)
					s = steps(s, int(m.Startup)+1, both(press(id), guard))
					if s.P[1].Action != act || s.P[1].Stun != want {
						t.Fatalf("on contact: action %d stun %d, want %d and %d", s.P[1].Action, s.P[1].Stun, act, want)
					}
					// Defender holds up: the jump starts on the first free frame.
					hit := s
					_, n := framesUntil(t, hit, 100, both(press(id), hold(BtnUp)), func(s *State) bool { return s.P[1].Action == ActAir })
					if n != int(want) {
						t.Errorf("defender free after %d frames, want %d", n, want)
					}
					_, n = framesUntil(t, hit, 100, both(hold(BtnUp), Input{}), func(s *State) bool { return s.P[0].Action == ActAir })
					if n != int(m.Active+m.Recovery) {
						t.Errorf("attacker free after %d frames, want %d", n, m.Active+m.Recovery)
					}
				})
			}
		}
	}
}

func TestMoveHitsOnlyOnce(t *testing.T) {
	s := fight(t, ossa, brug, 45)
	m := moveOf(ossa, hp)
	s = steps(s, int(m.Total), both(press(hp), Input{}))
	lost := gamedata.Data.Characters[brug].Health - s.P[1].Health
	if lost < m.Damage || lost > m.Damage+m.DamageSpread {
		t.Errorf("lost %d health to one heavy punch", lost)
	}
}

func TestCancels(t *testing.T) {
	neutral := Input{}
	tests := []struct {
		name    string
		first   uint8
		gap     int32
		guard   Input
		pressAt int // frame of the move on which the second press arrives
		second  uint8
		cancels bool
	}{
		{"on hit into a listed move", lp, 45, neutral, 6, hp, true},
		{"on block when the trigger is contact", lp, 45, hold(BtnBlock), 6, hp, true},
		{"last frame of the window", lp, 45, neutral, 10, hp, true},
		{"one frame after the window", lp, 45, neutral, 11, hp, false},
		{"press before the window is buffered", lp, 45, neutral, 3, hp, true},
		{"whiff does not cancel", lp, 200, neutral, 6, hp, false},
		{"unlisted target", lp, 45, neutral, 6, lk, false},
		{"hit-only cancel on hit", lk, 45, neutral, 7, hp, true},
		{"hit-only cancel on block", lk, 45, hold(BtnBlock | BtnDown), 7, hp, false},
		{"move without cancels", hp, 45, neutral, 10, hk, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := fight(t, ossa, brug, tt.gap)
			s = steps(s, tt.pressAt, both(press(tt.first), tt.guard)) // move frames 0..pressAt-1
			cancelled := false
			for range gamedata.Data.Rules.InputBuffer {
				before := s.P[0].ActionFrame
				s = Step(s, both(press(tt.second), tt.guard))
				if s.P[0].Move == tt.second {
					cancelled = true
					if before+1 >= moveOf(ossa, tt.first).Total {
						t.Fatal("this is a normal link, not a cancel")
					}
					break
				}
			}
			if cancelled != tt.cancels {
				t.Errorf("cancelled = %v, want %v", cancelled, tt.cancels)
			}
		})
	}

	// The cancelled heavy punch must be a true combo.
	s := fight(t, ossa, brug, 45)
	s = steps(s, 6, both(press(lp), neutral))
	s, _ = framesUntil(t, s, 30, both(press(hp), hold(BtnBlock)), func(s *State) bool {
		return s.P[0].Move == hp && s.P[0].Contact != ContactNone
	})
	if s.P[0].Contact != ContactHit {
		t.Error("light punch into heavy punch did not combo")
	}
}

func TestHeldOrRepeatedPressStartsOneMove(t *testing.T) {
	s := fight(t, ossa, brug, 300)
	starts := 0
	for range 120 {
		s = Step(s, both(press(lp), Input{}))
		if s.P[0].Action == ActMove && s.P[0].ActionFrame == 0 {
			starts++
		}
	}
	if starts != 1 {
		t.Errorf("holding a move started it %d times", starts)
	}
}

func TestThrow(t *testing.T) {
	r := gamedata.Data.Rules
	m := moveOf(ossa, throw)
	grab := func(t *testing.T, guard Input) State {
		s := fight(t, ossa, brug, 40)
		s = steps(s, int(m.Startup)+1, both(press(throw), guard))
		return s
	}
	t.Run("beats block", func(t *testing.T) {
		s := grab(t, hold(BtnBlock))
		if s.P[0].Action != ActThrowHold || s.P[1].Action != ActGrabbed {
			t.Fatalf("not grabbed: %+v", s.P)
		}
		full := s.P[1].Health
		s = steps(s, int(r.ThrowTechWindow)-1, FrameInputs{})
		if s.P[1].Health != full {
			t.Fatal("damage before the tech window closed")
		}
		s = Step(s, FrameInputs{})
		if s.P[1].Health != full-m.Damage || s.P[1].Action != ActKnockdown {
			t.Fatalf("throw did not complete: %+v", s.P[1])
		}
		if _, n := framesUntil(t, s, 100, both(Input{}, hold(BtnUp)), func(s *State) bool { return s.P[1].Action == ActAir }); n != int(m.Hitstun) {
			t.Errorf("victim up after %d frames, want %d", n, m.Hitstun)
		}
		if _, n := framesUntil(t, s, 100, both(hold(BtnUp), Input{}), func(s *State) bool { return s.P[0].Action == ActAir }); n != int(m.Recovery)+1 {
			t.Errorf("thrower free after %d frames, want %d", n, m.Recovery+1)
		}
	})
	for _, tt := range []struct {
		name string
		at   int // frames after the grab
		tech bool
	}{{"tech on the first frame", 1, true}, {"tech on the last frame", int(r.ThrowTechWindow), true}, {"tech too late", int(r.ThrowTechWindow) + 1, false}} {
		t.Run(tt.name, func(t *testing.T) {
			s := grab(t, Input{})
			full := s.P[1].Health
			s = steps(s, tt.at-1, FrameInputs{})
			s = Step(s, both(Input{}, press(throw)))
			if teched := s.P[1].Action == ActThrowTech && s.P[0].Action == ActThrowTech; teched != tt.tech {
				t.Fatalf("teched = %v, want %v", teched, tt.tech)
			}
			if (s.P[1].Health == full) != tt.tech {
				t.Errorf("health %d of %d", s.P[1].Health, full)
			}
			if tt.tech && (s.P[0].VX >= 0 || s.P[1].VX <= 0) {
				t.Errorf("tech did not push the fighters apart")
			}
		})
	}
	t.Run("simultaneous grabs tech", func(t *testing.T) {
		s := fight(t, ossa, ossa, 36)
		s = steps(s, int(m.Startup)+1, both(press(throw), press(throw)))
		if s.P[0].Action != ActThrowTech || s.P[1].Action != ActThrowTech {
			t.Errorf("actions %d and %d", s.P[0].Action, s.P[1].Action)
		}
	})
	t.Run("strike beats throw on the same frame", func(t *testing.T) {
		s := fight(t, ossa, brug, 40)
		s.P[0].Action, s.P[0].Move, s.P[0].ActionFrame = ActMove, throw, m.Startup-1
		s.P[1].Action, s.P[1].Move, s.P[1].ActionFrame = ActMove, lp, moveOf(brug, lp).Startup-1
		s = Step(s, FrameInputs{})
		if s.P[0].Action != ActHitstun || s.P[1].Action != ActMove {
			t.Errorf("actions %d and %d", s.P[0].Action, s.P[1].Action)
		}
	})
	for _, act := range []uint8{ActHitstun, ActBlockstun, ActKnockdown} {
		s := fight(t, ossa, brug, 40)
		s.P[1].Action, s.P[1].Stun = act, 60
		s = steps(s, 8, both(press(throw), Input{}))
		if s.P[0].Action == ActThrowHold {
			t.Errorf("grabbed a fighter in action %d", act)
		}
	}
	s := fight(t, ossa, brug, 40)
	s = steps(s, int(m.Startup)+1, both(press(throw), hold(BtnUp)))
	if s.P[0].Action == ActThrowHold {
		t.Error("grabbed an airborne fighter")
	}
}

func TestMovement(t *testing.T) {
	r := gamedata.Data.Rules
	c := gamedata.Data.Characters[ossa]
	s := fight(t, ossa, brug, 300)
	start := s.P[0].X

	if f := Step(s, both(hold(BtnRight), Input{})); f.P[0].X != start+c.WalkForward {
		t.Errorf("forward walk moved %d", f.P[0].X-start)
	}
	if b := Step(s, both(hold(BtnLeft), Input{})); b.P[0].X != start-c.WalkBack {
		t.Errorf("back walk moved %d", b.P[0].X-start)
	}
	if n := Step(s, both(hold(BtnLeft|BtnRight), Input{})); n.P[0].Action != ActIdle {
		t.Error("left and right together should be neutral")
	}
	if w := steps(s, 600, both(hold(BtnLeft), hold(BtnRight))); w.P[0].X != c.PushHalfWidth || w.P[1].X != r.ArenaWidth-gamedata.Data.Characters[brug].PushHalfWidth {
		t.Errorf("walls: x = %d and %d", w.P[0].X, w.P[1].X)
	}

	// Walking into each other never overlaps, in the open or against a wall.
	for range 600 {
		s = Step(s, both(hold(BtnRight), hold(BtnLeft)))
		if d := s.P[1].X - s.P[0].X; d < c.PushHalfWidth+gamedata.Data.Characters[brug].PushHalfWidth {
			t.Fatalf("fighters overlap: distance %d", d)
		}
	}

	// Jumping over the opponent switches sides and facing.
	s = fight(t, ossa, brug, 80)
	s = Step(s, both(hold(BtnUp|BtnRight), Input{}))
	s, _ = framesUntil(t, s, 100, both(Input{}, Input{}), func(s *State) bool { return s.P[0].Action == ActIdle })
	if s.P[0].X <= s.P[1].X || s.P[0].Facing != -1 || s.P[0].Y != 0 {
		t.Errorf("after the jump: %+v", s.P[0])
	}
	s = Step(s, FrameInputs{})
	if s.P[1].Facing != 1 {
		t.Error("opponent did not turn around")
	}
}

func TestAirborneHitLaunchesThenKnocksDown(t *testing.T) {
	s := fight(t, ossa, brug, 60)
	s.P[1].Y, s.P[1].VY, s.P[1].Action = 20*px, 200, ActAir
	s.P[0].Action, s.P[0].Move, s.P[0].ActionFrame = ActMove, hp, moveOf(ossa, hp).Startup-1
	s = Step(s, FrameInputs{})
	if s.P[1].Action != ActHitstun || s.P[1].VY != gamedata.Data.Rules.AirHitVelocity {
		t.Fatalf("not launched: %+v", s.P[1])
	}
	if !invulnerable(&s.P[1]) {
		t.Error("a launched fighter can be juggled")
	}
	s, _ = framesUntil(t, s, 100, FrameInputs{}, func(s *State) bool { return s.P[1].Y == 0 })
	if s.P[1].Action != ActKnockdown || s.P[1].Stun != gamedata.Data.Rules.AirHitKnockdown {
		t.Errorf("landed in %+v", s.P[1])
	}
}

func TestRoundEnd(t *testing.T) {
	r := gamedata.Data.Rules
	kill := func(s *State, a int) { // player a lands a light punch on the next frame
		s.P[a].Action, s.P[a].Move = ActMove, lp
		s.P[a].ActionFrame = moveOf(s.P[a].Char, lp).Startup - 1
		s.P[1-a].Health = 1
	}
	tests := []struct {
		name   string
		setup  func(*State)
		in     FrameInputs
		result uint8
	}{
		{"knockout by player 1", func(s *State) { kill(s, 0) }, FrameInputs{}, ResultP1},
		{"knockout by player 2", func(s *State) { kill(s, 1) }, FrameInputs{}, ResultP2},
		{"double knockout", func(s *State) { kill(s, 0); kill(s, 1) }, FrameInputs{}, ResultDraw},
		{"time-out, player 1 ahead", func(s *State) { s.RoundTimer = 1; s.P[1].Health-- }, FrameInputs{}, ResultP1},
		{"time-out, player 2 ahead", func(s *State) { s.RoundTimer = 1; s.P[0].Health-- }, FrameInputs{}, ResultP2},
		{"time-out, equal health", func(s *State) { s.RoundTimer = 1 }, FrameInputs{}, ResultDraw},
		{"knockout on the last frame beats the timer", func(s *State) { s.RoundTimer = 1; kill(s, 1); s.P[1].Health = 1 }, FrameInputs{}, ResultP2},
		{"player 1 forfeits", func(*State) {}, FrameInputs{Forfeit: 1}, ResultP2},
		{"player 2 forfeits", func(*State) {}, FrameInputs{Forfeit: 2}, ResultP1},
		{"both forfeit", func(*State) {}, FrameInputs{Forfeit: 3}, ResultDraw},
		{"forfeit during the intro", func(s *State) { s.Phase, s.PhaseTimer = PhaseIntro, 10 }, FrameInputs{Forfeit: 1}, ResultP2},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := fight(t, ossa, ossa, 45)
			tt.setup(&s)
			s = Step(s, tt.in)
			if s.Phase != PhaseRoundEnd || s.RoundResult != tt.result {
				t.Fatalf("phase %d result %d, want result %d", s.Phase, s.RoundResult, tt.result)
			}
			for i := range s.P[:s.N] {
				want := tt.result >> i & 1
				if tt.result == ResultDraw {
					want = 0 // a drawn round is played again
				}
				if s.P[i].Wins != want {
					t.Errorf("player %d has %d wins, want %d", i, s.P[i].Wins, want)
				}
			}
			s, n := framesUntil(t, s, 1000, FrameInputs{}, func(s *State) bool { return s.Phase != PhaseRoundEnd })
			if n != int(r.RoundEndFrames) || s.Phase != PhaseIntro || s.Round != 2 {
				t.Errorf("after %d frames: phase %d round %d", n, s.Phase, s.Round)
			}
			for i := range s.P[:s.N] {
				if s.P[i].Health != gamedata.Data.Characters[ossa].Health || s.P[i].X != r.StartX[i] {
					t.Errorf("player %d not reset: %+v", i, s.P[i])
				}
			}
		})
	}
	t.Run("full timer", func(t *testing.T) {
		s, _ := NewMatch(1, []uint8{ossa, brug})
		s, n := framesUntil(t, s, 10000, FrameInputs{}, func(s *State) bool { return s.Phase == PhaseRoundEnd })
		if n != int(r.IntroFrames)+int(r.RoundFrames) || s.RoundResult != ResultDraw {
			t.Errorf("round ended after %d frames with result %d", n, s.RoundResult)
		}
	})
}

func TestMatchEnd(t *testing.T) {
	tests := []struct {
		name     string
		forfeits []uint8 // one per round
		want     uint8
	}{
		{"two straight rounds", []uint8{2, 2}, ResultP1},
		{"comeback", []uint8{2, 1, 1}, ResultP2},
		{"a draw counts for nobody", []uint8{3, 1, 1}, ResultP2},
		{"one round each, a drawn round, then a decision", []uint8{1, 2, 3, 2}, ResultP1},
		{"last round decides", []uint8{3, 1, 3, 2, 2}, ResultP1},
		{"ahead after the last round", []uint8{3, 3, 1, 3, 3}, ResultP2},
		{"level after the last round", []uint8{3, 1, 3, 2, 3}, ResultDraw},
		{"nothing but draws", []uint8{3, 3, 3, 3, 3}, ResultDraw},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, _ := NewMatch(1, []uint8{ossa, brug})
			for i, f := range tt.forfeits {
				if s.Phase != PhaseIntro || int(s.Round) != i+1 {
					t.Fatalf("round %d: phase %d, round %d", i+1, s.Phase, s.Round)
				}
				s = Step(s, FrameInputs{Forfeit: f})
				s = steps(s, int(gamedata.Data.Rules.RoundEndFrames), FrameInputs{})
			}
			if s.Phase != PhaseMatchEnd || s.MatchResult != tt.want {
				t.Fatalf("phase %d result %d, want result %d", s.Phase, s.MatchResult, tt.want)
			}
			after := Step(s, FrameInputs{P: [MaxPlayers]Input{press(lp), hold(BtnLeft)}, Forfeit: 1})
			s.Frame++
			if after != s {
				t.Error("a finished match changed")
			}
		})
	}
}

func TestIntroIgnoresInputs(t *testing.T) {
	s, _ := NewMatch(1, []uint8{ossa, brug})
	x := s.P[0].X
	s = steps(s, int(gamedata.Data.Rules.IntroFrames), both(Input{BtnRight, lp}, Input{}))
	if s.Phase != PhaseFight || s.P[0].X != x {
		t.Fatalf("phase %d, moved %d", s.Phase, s.P[0].X-x)
	}
	// A button held through the intro is not a press on the first fight frame.
	if s = Step(s, both(press(lp), Input{})); s.P[0].Action == ActMove {
		t.Error("held button started a move")
	}
}

func TestInvalidInputsAreHarmless(t *testing.T) {
	s := fight(t, ossa, brug, 60)
	if got, want := Step(s, both(Input{0xe0, 200}, Input{})), Step(s, FrameInputs{}); got != want {
		t.Error("unknown buttons or moves changed the result")
	}
	if (Input{Buttons: BtnMask, Move: throw}).Valid() == false || (Input{Move: gamedata.MoveCount}).Valid() || (Input{Buttons: BtnMask + 1}).Valid() {
		t.Error("Valid is wrong")
	}
	if _, err := NewMatch(1, []uint8{0, 99}); err == nil {
		t.Error("unknown character accepted")
	}
}

// The mirrored match with swapped inputs must be the mirror image: no player-one advantage.
func TestNoSideBias(t *testing.T) {
	mirror := func(s State) State {
		s.P[0], s.P[1] = s.P[1], s.P[0]
		for i := range s.P[:s.N] {
			p := &s.P[i]
			p.X = gamedata.Data.Rules.ArenaWidth - p.X
			p.VX, p.Facing = -p.VX, -p.Facing
		}
		return s
	}
	flip := func(in Input) Input {
		b := in.Buttons &^ (BtnLeft | BtnRight)
		if in.Buttons&BtnLeft != 0 {
			b |= BtnRight
		}
		if in.Buttons&BtnRight != 0 {
			b |= BtnLeft
		}
		return Input{b, in.Move}
	}
	a, _ := NewMatch(5, []uint8{ossa, ossa})
	b := mirror(a)
	seed := uint64(77)
	for f := range 6000 {
		var in FrameInputs
		in, seed = randomInputs(seed, in)
		a.RNG, b.RNG = uint64(f), uint64(f)
		a, b = Step(a, in), Step(b, both(flip(in.P[1]), flip(in.P[0])))
		m := mirror(b)
		a.RNG, m.RNG = 0, 0
		m.RoundResult = m.RoundResult&1<<1 | m.RoundResult>>1
		m.MatchResult = m.MatchResult&1<<1 | m.MatchResult>>1
		if a != m {
			t.Fatalf("frame %d differs:\n%+v\n%+v", f, a, m)
		}
	}
}
