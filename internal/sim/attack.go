package sim

import "streetchampion/internal/gamedata"

// resolveAttacks decides what both fighters' attacks do from the same snapshot of the state,
// then applies the outcomes, so trades and double knockouts are symmetrical.
func resolveAttacks(s *State) {
	var contact [2]uint8
	var grab [2]bool
	for i := range s.P {
		contact[i] = strike(&s.P[i], &s.P[1-i])
		grab[i] = grabs(&s.P[i], &s.P[1-i])
	}
	// A strike beats a grab that connects on the same frame.
	for i := range s.P {
		if contact[1-i] != ContactNone {
			grab[i] = false
		}
	}
	if grab[0] && grab[1] {
		throwTech(s)
		return
	}

	// One draw serves both sides of a trade, so neither player slot is favoured.
	var random uint64
	if contact[0] == ContactHit || contact[1] == ContactHit {
		random = draw(s)
	}
	attackers := s.P
	for i := range s.P {
		if contact[i] != ContactNone {
			s.P[i].Contact = contact[i]
		}
	}
	for i := range s.P {
		att, def := &attackers[i], &s.P[1-i]
		switch {
		case contact[i] != ContactNone:
			applyStrike(att, def, contact[i], -awayFrom(s, i), random)
		case grab[i]:
			hold := &s.P[i]
			hold.Action, hold.ActionFrame, hold.VX = ActThrowHold, 0, 0
			def.Action, def.ActionFrame, def.Stun, def.VX = ActGrabbed, 0, 0, 0
			def.Move, def.Contact, def.Crouching = gamedata.MoveNone, ContactNone, 0
			clearBuffer(def)
		}
	}
}

func applyStrike(att, def *Player, contact uint8, dir int32, random uint64) {
	m := currentMove(att)
	def.ActionFrame, def.Move, def.Contact = 0, gamedata.MoveNone, ContactNone
	if contact == ContactBlocked {
		// A block costs a little health, but never the round.
		def.Health = max(1, def.Health-m.Damage*gamedata.Data.Rules.BlockDamagePercent/100)
		def.Action, def.Stun, def.VX = ActBlockstun, m.Blockstun, dir*m.KnockbackBlock
		return
	}
	def.Health = max(0, def.Health-m.Damage-spread(m, random))
	def.Action, def.Stun, def.VX = ActHitstun, m.Hitstun, dir*m.KnockbackHit
	def.Crouching = 0
	if airborne(def) {
		def.VY = gamedata.Data.Rules.AirHitVelocity
	}
}

// strike reports what att's strike does to def on this frame.
func strike(att, def *Player) uint8 {
	if att.Action != ActMove || att.Contact != ContactNone || invulnerable(def) {
		return ContactNone
	}
	m := currentMove(att)
	if m.Throw || !connects(att, def, m) {
		return ContactNone
	}
	if blocks(def, att, m) {
		return ContactBlocked
	}
	return ContactHit
}

// grabs reports whether att's throw catches def, who must be grounded and not in stun.
func grabs(att, def *Player) bool {
	if att.Action != ActMove || att.Contact != ContactNone || airborne(def) || invulnerable(def) ||
		def.Action == ActHitstun || def.Action == ActBlockstun {
		return false
	}
	m := currentMove(att)
	return m.Throw && connects(att, def, m)
}

func invulnerable(p *Player) bool {
	switch p.Action {
	case ActKnockdown, ActThrowHold, ActGrabbed, ActThrowTech:
		return true
	case ActHitstun:
		return airborne(p) // no juggles
	}
	return false
}

func blocks(def, att *Player, m *gamedata.Move) bool {
	if def.Action != ActBlock && def.Action != ActBlockstun {
		return false
	}
	if side := att.X - def.X; side*int32(def.Facing) < 0 {
		return false // hit from behind
	}
	guard := m.Guard
	if airborne(att) {
		guard = gamedata.GuardHigh
	}
	switch guard {
	case gamedata.GuardLow:
		return def.Crouching != 0
	case gamedata.GuardHigh:
		return def.Crouching == 0
	}
	return true
}

func connects(att, def *Player, m *gamedata.Move) bool {
	hit, hurt := &m.Frames[att.ActionFrame].Hit, hurtboxes(def)
	for i := range hit.Box[:hit.N] {
		for j := range hurt.Box[:hurt.N] {
			if overlap(place(att, &hit.Box[i]), place(def, &hurt.Box[j])) {
				return true
			}
		}
	}
	return false
}

func hurtboxes(p *Player) *gamedata.BoxSet {
	c := character(p)
	switch {
	case p.Action == ActMove:
		return &c.Moves[p.Move].Frames[p.ActionFrame].Hurt
	case p.Action == ActKnockdown:
		return &c.Down
	case airborne(p):
		return &c.Air
	case p.Crouching != 0:
		return &c.Crouch
	}
	return &c.Stand
}

// place converts a box from fighter space to arena space, mirroring it when facing left.
func place(p *Player, b *gamedata.Box) gamedata.Box {
	if p.Facing < 0 {
		return gamedata.Box{X0: p.X - b.X1, Y0: p.Y + b.Y0, X1: p.X - b.X0, Y1: p.Y + b.Y1}
	}
	return gamedata.Box{X0: p.X + b.X0, Y0: p.Y + b.Y0, X1: p.X + b.X1, Y1: p.Y + b.Y1}
}

func overlap(a, b gamedata.Box) bool {
	return a.X0 < b.X1 && b.X0 < a.X1 && a.Y0 < b.Y1 && b.Y0 < a.Y1
}
