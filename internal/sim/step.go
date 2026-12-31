package sim

import "streetchampion/internal/gamedata"

// Step simulates frame s.Frame and returns the state after it.
//
// All fighters are treated alike: each stage reads only what the previous stage left
// behind, so the result does not depend on which player is processed first.
func Step(s State, in FrameInputs) State {
	switch s.Phase {
	case PhaseIntro:
		for i := range s.P[:s.N] {
			s.P[i].PrevMove = sanitize(in.P[i]).Move
		}
		if forfeit(&s, in.Forfeit) {
			break
		}
		if s.PhaseTimer--; s.PhaseTimer == 0 {
			s.Phase = PhaseFight
		}
	case PhaseFight:
		stepFight(&s, in)
	case PhaseRoundEnd:
		for i := range s.P[:s.N] {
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

// forfeit applies the server's ruling and reports whether it ended the round. In a brawl the others
// fight on while at least two are left.
func forfeit(s *State, mask uint8) bool {
	if mask &= standing(s); mask == 0 {
		return false
	}
	left := standing(s) &^ mask
	if left&(left-1) == 0 {
		endRound(s, left)
		return true
	}
	for i := range s.P[:s.N] {
		if mask>>i&1 == 0 {
			continue
		}
		p := &s.P[i]
		if p.Action == ActThrowHold || p.Action == ActGrabbed {
			o := &s.P[p.Other]
			o.Action, o.ActionFrame, o.Move = ActIdle, 0, gamedata.MoveNone
		}
		p.Health = 0
		fall(p)
	}
	return false
}

// fall lays down a fighter who is out of the round.
func fall(p *Player) {
	p.Action, p.ActionFrame, p.Stun = ActHitstun, 0, 1
	p.Move, p.Contact, p.Crouching, p.Hits, p.Safe = gamedata.MoveNone, ContactNone, 0, 0, 0
	p.VY = gamedata.Data.Rules.AirHitVelocity
	clearBuffer(p)
}

// standing is the mask of the players who are not knocked out.
func standing(s *State) (mask uint8) {
	for i := range s.P[:s.N] {
		if !out(&s.P[i]) {
			mask |= 1 << i
		}
	}
	return mask
}

// endRound credits the round to its winner. If the winners mask names several players or, as when
// both forfeit, nobody, the round is a draw, which credits nobody and is played again.
func endRound(s *State, winners uint8) {
	if winners == 0 {
		winners = everyone(s)
	}
	s.RoundResult = winners
	if winners&(winners-1) == 0 {
		for i := range s.P[:s.N] {
			s.P[i].Wins += winners >> i & 1
		}
	}
	s.Phase = PhaseRoundEnd
	s.PhaseTimer = gamedata.Data.Rules.RoundEndFrames
}

// matchResult is ResultNone while the match goes on. Drawn rounds could repeat forever, so after
// the last allowed round the player with most wins takes the match; only then can it be drawn.
func matchResult(s *State) uint8 {
	f := format(s)
	var most, leaders uint8
	for i := range s.P[:s.N] {
		switch w := s.P[i].Wins; {
		case w > most:
			most, leaders = w, 1<<i
		case w == most:
			leaders |= 1 << i
		}
	}
	if most < f.RoundsToWin && s.Round < f.MaxRounds {
		return ResultNone
	}
	return leaders
}

func stepFight(s *State, in FrameInputs) {
	if forfeit(s, in.Forfeit) {
		return
	}
	var inputs [MaxPlayers]Input
	for i := range s.P[:s.N] {
		inputs[i] = sanitize(in.P[i])
		bufferPress(&s.P[i], inputs[i].Move)
	}
	turnToFace(s, &inputs)
	for i := range s.P[:s.N] {
		if !out(&s.P[i]) {
			act(s, &s.P[i], inputs[i])
		}
	}
	for i := range s.P[:s.N] {
		move(s, &s.P[i])
	}
	separateAll(s)
	resolveThrowHolds(s)
	before := standing(s)
	resolveAttacks(s)

	s.RoundTimer--
	switch left := standing(s); {
	case left == 0:
		endRound(s, before) // the last ones fell together
	case left&(left-1) == 0:
		endRound(s, left)
	case s.RoundTimer == 0:
		endRound(s, healthLeaders(s))
	}
}

// healthLeaders compares the shares of health left, a/A and b/B, as a*B and b*A. Points would
// favour the character that starts with more of them.
func healthLeaders(s *State) uint8 {
	best, leaders := 0, uint8(1)
	for i := 1; i < int(s.N); i++ {
		p, q := &s.P[i], &s.P[best]
		a := int64(p.Health) * int64(character(q).Health)
		b := int64(q.Health) * int64(character(p).Health)
		switch {
		case a > b:
			best, leaders = i, 1<<i
		case a == b:
			leaders |= 1 << i
		}
	}
	return leaders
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

// resolveThrowHolds advances each grab: the victim can tech within the window, else takes it.
func resolveThrowHolds(s *State) {
	r := &gamedata.Data.Rules
	for i := range s.P[:s.N] {
		att := &s.P[i]
		if att.Action != ActThrowHold {
			continue
		}
		def := &s.P[heldBy(s, i)]
		att.ActionFrame++
		def.ActionFrame++
		if def.BufMove == gamedata.MoveThrow {
			throwTech(att, def)
			continue
		}
		if att.ActionFrame < r.ThrowTechWindow {
			continue
		}
		m := currentMove(att)
		def.Health = max(0, def.Health-m.Damage-spread(m, draw(s)))
		def.Action, def.ActionFrame, def.Stun = ActKnockdown, 0, m.Hitstun
		def.VX = m.KnockbackHit * int32(att.Facing)
		clearBuffer(def)
		// The next frame is the first recovery frame.
		att.Action, att.ActionFrame, att.Contact = ActMove, m.Startup+m.Active-1, ContactHit
	}
}

// heldBy is the player whom player i holds.
func heldBy(s *State, i int) int {
	if brawl(s) {
		return int(s.P[i].Other)
	}
	return 1 - i
}

func throwTech(a, b *Player) {
	r := &gamedata.Data.Rules
	da, db := awayFrom(a, b), awayFrom(b, a)
	for _, p := range [2]*Player{a, b} {
		p.Action, p.ActionFrame, p.Stun = ActThrowTech, 0, r.ThrowTechRecovery
		p.Move, p.Contact, p.Crouching = gamedata.MoveNone, ContactNone, 0
		clearBuffer(p)
	}
	a.VX, b.VX = r.ThrowTechPushback*da, r.ThrowTechPushback*db
}

// awayFrom returns the direction that leads p away from o.
func awayFrom(p, o *Player) int32 {
	switch {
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

func turnToFace(s *State, inputs *[MaxPlayers]Input) {
	for i := range s.P[:s.N] {
		p := &s.P[i]
		if airborne(p) || out(p) {
			continue
		}
		// Fighters turn only when free to act, which includes the frame control returns.
		free := p.Action <= ActBlock || p.Stun == 1 ||
			p.Action == ActMove && p.ActionFrame+1 >= currentMove(p).Total
		if !free {
			continue
		}
		if brawl(s) {
			p.Facing = brawlFacing(s, i, inputs[i])
		} else if o := &s.P[1-i]; p.X != o.X {
			p.Facing = int8(-awayFrom(p, o))
		}
	}
}

// brawlFacing: with rivals on both sides players choose whom to face, by holding that direction.
// Otherwise they keep facing the way they do until nobody is left on that side.
func brawlFacing(s *State, i int, in Input) int8 {
	p := &s.P[i]
	if dir := direction(in); dir != 0 {
		return int8(dir)
	}
	behind := false
	for k := range s.P[:s.N] {
		switch o := &s.P[k]; {
		case k == i || out(o) || o.X == p.X:
		case (o.X > p.X) == (p.Facing > 0):
			return p.Facing
		default:
			behind = true
		}
	}
	if behind {
		return -p.Facing
	}
	return p.Facing
}

func direction(in Input) int32 {
	return int32(in.Buttons&BtnRight/BtnRight) - int32(in.Buttons&BtnLeft/BtnLeft)
}

// act advances the current action and, if the fighter is free, applies the input.
func act(s *State, p *Player, in Input) {
	switch p.Action {
	case ActThrowHold, ActGrabbed:
		p.Hits = 0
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
		if p.Action == ActKnockdown && brawl(s) {
			p.Safe = gamedata.Data.Rules.SafeFrames + 1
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
	p.ActionFrame, p.Move, p.Contact, p.Crouching, p.Hits = 0, gamedata.MoveNone, ContactNone, 0, 0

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
	dir := direction(in)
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
	p.Contact, p.Crouching, p.Safe = ContactNone, 0, 0
	clearBuffer(p)
	if !airborne(p) {
		p.VX = 0
	}
}

func move(s *State, p *Player) {
	r := &gamedata.Data.Rules
	if p.Safe > 0 {
		p.Safe--
	}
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
	clampToArena(s, p)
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

func clampToArena(s *State, p *Player) {
	w, f := character(p).PushHalfWidth, format(s)
	p.X = min(max(p.X, f.Left+w), f.Right-w)
}

// separateAll keeps the fighters apart. In a brawl they are taken from left to right, not by
// player, and twice, because pushing one pair apart can push one of them into a third.
func separateAll(s *State) {
	if !brawl(s) {
		separate(s, &s.P[0], &s.P[1])
		return
	}
	var order [MaxPlayers]uint8
	n := 0
	for i := range s.P[:s.N] {
		if a := s.P[i].Action; out(&s.P[i]) || a == ActThrowHold || a == ActGrabbed {
			continue
		}
		k := n
		for ; k > 0 && leftOf(&s.P[i], &s.P[order[k-1]]); k-- {
			order[k] = order[k-1]
		}
		order[k] = uint8(i)
		n++
	}
	for range 2 {
		for i := range n {
			for k := i + 1; k < n; k++ {
				separate(s, &s.P[order[i]], &s.P[order[k]])
			}
		}
	}
}

// leftOf orders fighters by place. Those on the very same spot, as when both landed at a wall, are
// told apart by anything but their seats.
func leftOf(p, q *Player) bool {
	switch {
	case p.X != q.X:
		return p.X < q.X
	case p.Y != q.Y:
		return p.Y < q.Y
	case p.VX != q.VX:
		return p.VX < q.VX
	}
	return p.Health < q.Health
}

// separate pushes overlapping fighters apart equally. If a wall stops one of them, the other
// takes the rest.
func separate(s *State, a, b *Player) {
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
	clampToArena(s, left)
	clampToArena(s, right)
	if rest := ca.PushHalfWidth + cb.PushHalfWidth - (right.X - left.X); rest > 0 {
		if left.X <= format(s).Left+character(left).PushHalfWidth {
			right.X += rest
		} else {
			left.X -= rest
		}
	}
}
