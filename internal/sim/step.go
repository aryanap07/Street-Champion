package sim

import "streetchampion/internal/gamedata"

// Step simulates frame s.Frame and returns the state after it.
//
// Both fighters are treated alike: each stage reads only what the previous stage left
// behind, so the result does not depend on which player is processed first.
func Step(s State, in FrameInputs) State {
	switch s.Phase {
	case PhaseIntro:
		for i := range s.P {
			s.P[i].PrevMove = sanitize(in.P[i]).Move
		}
		if in.Forfeit&ResultDraw != 0 {
			endRound(&s, ResultDraw&^in.Forfeit)
			break
		}
		if s.PhaseTimer--; s.PhaseTimer == 0 {
			s.Phase = PhaseFight
		}
	case PhaseFight:
		stepFight(&s, in)
	case PhaseRoundEnd:
		for i := range s.P {
			s.P[i].PrevMove = sanitize(in.P[i]).Move
		}
		if s.PhaseTimer--; s.PhaseTimer == 0 {
			if s.MatchResult = matchResult(&s); s.MatchResult != ResultNone {
				s.Phase = PhaseMatchEnd
			} else {
				startRound(&s, s.Round+1)
			}
		}
	}
	s.Frame++
	return s
}

func sanitize(in Input) Input {
	in.Buttons &= BtnMask
	if in.Move >= gamedata.MoveCount {
		in.Move = gamedata.MoveNone
	}
	return in
}

// endRound credits the round to its winner. If the winners mask names both players or, as when
// both forfeit, neither, the round is a draw, which credits nobody and is played again.
func endRound(s *State, winners uint8) {
	if winners == 0 {
		winners = ResultDraw
	}
	s.RoundResult = winners
	if winners != ResultDraw {
		s.P[winners>>1].Wins++
	}
	s.Phase = PhaseRoundEnd
	s.PhaseTimer = gamedata.Data.Rules.RoundEndFrames
}

// matchResult is ResultNone while the match goes on. Drawn rounds could repeat forever, so after
// the last allowed round the player with more wins takes the match; only then can it be drawn.
func matchResult(s *State) uint8 {
	r := &gamedata.Data.Rules
	a, b := s.P[0].Wins, s.P[1].Wins
	switch {
	case max(a, b) < r.RoundsToWin && s.Round < r.MaxRounds:
		return ResultNone
	case a > b:
		return ResultP1
	case b > a:
		return ResultP2
	}
	return ResultDraw
}

func stepFight(s *State, in FrameInputs) {
	if f := in.Forfeit & ResultDraw; f != 0 {
		endRound(s, ResultDraw&^f)
		return
	}
	var inputs [2]Input
	for i := range s.P {
		inputs[i] = sanitize(in.P[i])
		bufferPress(&s.P[i], inputs[i].Move)
	}
	turnToFace(s)
	for i := range s.P {
		act(&s.P[i], inputs[i])
	}
	for i := range s.P {
		move(&s.P[i])
	}
	separate(s)
	resolveThrowHold(s)
	resolveAttacks(s)

	s.RoundTimer--
	switch ko := knockedOut(s); {
	case ko != 0:
		endRound(s, ResultDraw&^ko)
	case s.RoundTimer == 0:
		endRound(s, healthLeader(s))
	}
}

func knockedOut(s *State) uint8 {
	var ko uint8
	for i := range s.P {
		if s.P[i].Health <= 0 {
			ko |= 1 << i
		}
	}
	return ko
}

// healthLeader compares the shares of health left, a/A and b/B, as a*B and b*A. Points would
// favour the character that starts with more of them.
func healthLeader(s *State) uint8 {
	a := int64(s.P[0].Health) * int64(character(&s.P[1]).Health)
	b := int64(s.P[1].Health) * int64(character(&s.P[0]).Health)
	switch {
	case a > b:
		return ResultP1
	case b > a:
		return ResultP2
	}
	return ResultDraw
}

// bufferPress records a press, which is a change to a non-zero move ID. Because presses are
// edges, repeating a predicted input never starts a second move.
func bufferPress(p *Player, move uint8) {
	if p.BufTimer > 0 {
		if p.BufTimer--; p.BufTimer == 0 {
			p.BufMove = gamedata.MoveNone
		}
	}
	if move != gamedata.MoveNone && move != p.PrevMove {
		p.BufMove, p.BufTimer = move, gamedata.Data.Rules.InputBuffer
	}
	p.PrevMove = move
}

func clearBuffer(p *Player) { p.BufMove, p.BufTimer = gamedata.MoveNone, 0 }

// resolveThrowHold advances a grab: the victim can tech within the window, else takes it.
func resolveThrowHold(s *State) {
	r := &gamedata.Data.Rules
	for i := range s.P {
		att, def := &s.P[i], &s.P[1-i]
		if att.Action != ActThrowHold {
			continue
		}
		att.ActionFrame++
		def.ActionFrame++
		if def.BufMove == gamedata.MoveThrow {
			throwTech(s)
			return
		}
		if att.ActionFrame < r.ThrowTechWindow {
			return
		}
		m := currentMove(att)
		def.Health = max(0, def.Health-m.Damage-spread(m, draw(s)))
		def.Action, def.ActionFrame, def.Stun = ActKnockdown, 0, m.Hitstun
		def.VX = m.KnockbackHit * int32(att.Facing)
		clearBuffer(def)
		// The next frame is the first recovery frame.
		att.Action, att.ActionFrame, att.Contact = ActMove, m.Startup+m.Active-1, ContactHit
		return
	}
}

func throwTech(s *State) {
	r := &gamedata.Data.Rules
	for i := range s.P {
		p := &s.P[i]
		p.Action, p.ActionFrame, p.Stun = ActThrowTech, 0, r.ThrowTechRecovery
		p.Move, p.Contact, p.Crouching = gamedata.MoveNone, ContactNone, 0
		p.VX = r.ThrowTechPushback * awayFrom(s, i)
		clearBuffer(p)
	}
}

// awayFrom returns the direction that leads player i away from the opponent.
func awayFrom(s *State, i int) int32 {
	switch p, o := &s.P[i], &s.P[1-i]; {
	case p.X < o.X:
		return -1
	case p.X > o.X:
		return 1
	default:
		return -int32(p.Facing)
	}
}

func draw(s *State) (v uint64) {
	s.RNG, v = nextRandom(s.RNG)
	return v
}

// spread is the random part of a move's damage, given a random draw.
func spread(m *gamedata.Move, v uint64) int32 {
	return int32(v % uint64(m.DamageSpread+1))
}

func turnToFace(s *State) {
	for i := range s.P {
		p, o := &s.P[i], &s.P[1-i]
		if airborne(p) || p.X == o.X {
			continue
		}
		// Fighters turn only when free to act, which includes the frame control returns.
		free := p.Action <= ActBlock || p.Stun == 1 ||
			p.Action == ActMove && p.ActionFrame+1 >= currentMove(p).Total
		if !free {
			continue
		}
		p.Facing = 1
		if o.X < p.X {
			p.Facing = -1
		}
	}
}

// act advances the current action and, if the fighter is free, applies the input.
func act(p *Player, in Input) {
	switch p.Action {
	case ActThrowHold, ActGrabbed:
		return
	case ActLanding, ActHitstun, ActBlockstun, ActKnockdown, ActThrowTech:
		if p.Stun > 0 {
			p.Stun--
		}
		if p.Action == ActBlockstun && in.Buttons&BtnBlock != 0 {
			p.Crouching = in.Buttons & BtnDown / BtnDown
		}
		// A launched fighter stays helpless until it lands.
		if p.Stun > 0 || airborne(p) {
			return
		}
	case ActMove:
		p.ActionFrame++
		if canCancel(p) {
			startMove(p)
			return
		}
		if p.ActionFrame < currentMove(p).Total {
			return
		}
	}
	p.ActionFrame, p.Move, p.Contact, p.Crouching = 0, gamedata.MoveNone, ContactNone, 0

	if airborne(p) {
		p.Action = ActAir
		if p.BufTimer > 0 && character(p).Moves[p.BufMove].AirUsable {
			startMove(p)
		}
		return
	}

	p.VX = 0
	if p.BufTimer > 0 {
		startMove(p)
		return
	}
	c := character(p)
	dir := int32(in.Buttons&BtnRight/BtnRight) - int32(in.Buttons&BtnLeft/BtnLeft)
	switch {
	case in.Buttons&BtnUp != 0:
		p.Action = ActAir
		p.VX, p.VY = dir*c.JumpDrift, c.JumpVelocity
	case in.Buttons&BtnBlock != 0:
		p.Action = ActBlock
		p.Crouching = in.Buttons & BtnDown / BtnDown
	case in.Buttons&BtnDown != 0:
		p.Action = ActCrouch
		p.Crouching = 1
	case dir != 0:
		p.Action = ActWalk
		if dir == int32(p.Facing) {
			p.VX = dir * c.WalkForward
		} else {
			p.VX = dir * c.WalkBack
		}
	default:
		p.Action = ActIdle
	}
}

func canCancel(p *Player) bool {
	m := currentMove(p)
	if p.BufTimer == 0 || m.CancelInto>>p.BufMove&1 == 0 || p.ActionFrame < m.CancelFrom || p.ActionFrame > m.CancelTo {
		return false
	}
	if airborne(p) && !character(p).Moves[p.BufMove].AirUsable {
		return false
	}
	switch m.CancelOn {
	case gamedata.CancelAlways:
		return true
	case gamedata.CancelContact:
		return p.Contact != ContactNone
	case gamedata.CancelHit:
		return p.Contact == ContactHit
	}
	return false
}

func startMove(p *Player) {
	p.Action, p.Move, p.ActionFrame = ActMove, p.BufMove, 0
	p.Contact, p.Crouching = ContactNone, 0
	clearBuffer(p)
	if !airborne(p) {
		p.VX = 0
	}
}

func move(p *Player) {
	r := &gamedata.Data.Rules
	switch {
	case p.Action == ActThrowHold || p.Action == ActGrabbed:
		p.VX, p.VY = 0, 0
	case airborne(p):
		p.X += p.VX
		p.Y += p.VY
		p.VY -= character(p).Gravity
		if p.Y <= 0 {
			land(p)
		}
	default:
		p.X += p.VX
		if p.Stun > 0 {
			p.VX = towardZero(p.VX, r.Friction)
		}
	}
	clampToArena(p)
}

func land(p *Player) {
	r := &gamedata.Data.Rules
	p.Y, p.VX, p.VY = 0, 0, 0
	if p.Action == ActHitstun {
		p.Action, p.Stun = ActKnockdown, r.AirHitKnockdown
	} else {
		p.Action, p.Stun = ActLanding, r.LandingTime
	}
	p.ActionFrame, p.Move, p.Contact = 0, gamedata.MoveNone, ContactNone
}

func towardZero(v, by int32) int32 {
	if v > 0 {
		return max(0, v-by)
	}
	return min(0, v+by)
}

func clampToArena(p *Player) {
	w := character(p).PushHalfWidth
	p.X = min(max(p.X, w), gamedata.Data.Rules.ArenaWidth-w)
}

// separate pushes overlapping fighters apart equally. If a wall stops one of them, the other
// takes the rest.
func separate(s *State) {
	a, b := &s.P[0], &s.P[1]
	if a.Action == ActGrabbed || b.Action == ActGrabbed {
		return
	}
	ca, cb := character(a), character(b)
	if a.Y >= b.Y+cb.PushHeight || b.Y >= a.Y+ca.PushHeight {
		return
	}
	left, right := a, b
	if a.X > b.X || a.X == b.X && a.Facing < 0 {
		left, right = b, a
	}
	overlap := ca.PushHalfWidth + cb.PushHalfWidth - (right.X - left.X)
	if overlap <= 0 {
		return
	}
	left.X -= (overlap + 1) / 2
	right.X += (overlap + 1) / 2
	clampToArena(left)
	clampToArena(right)
	if rest := ca.PushHalfWidth + cb.PushHalfWidth - (right.X - left.X); rest > 0 {
		if left.X <= character(left).PushHalfWidth {
			right.X += rest
		} else {
			left.X -= rest
		}
	}
}
