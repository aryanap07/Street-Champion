package sim

import "streetchampion/internal/gamedata"

const nobody = -1

// resolveAttacks decides what all attacks do from the same snapshot of the state, then applies the
// outcomes, so trades and double knockouts are symmetrical. A strike hits everybody it touches.
func resolveAttacks(s *State) {
	n := int(s.N)
	var contact [MaxPlayers][MaxPlayers]uint8 // attacker, defender
	var struck [MaxPlayers]bool
	hit := false
	for i := range n {
		for k := range n {
			if i == k || out(&s.P[i]) || out(&s.P[k]) {
				continue
			}
			c := strike(&s.P[i], &s.P[k])
			contact[i][k] = c
			struck[k] = struck[k] || c != ContactNone
			hit = hit || c == ContactHit
		}
	}
	grab := resolveGrabs(s, &struck)

	// One draw serves all sides of a trade, so no player slot is favoured.
	var random uint64
	if hit {
		random = draw(s)
	}
	attackers := s.P
	for i := range n {
		for k := range n {
			if c := contact[i][k]; c != ContactNone && s.P[i].Contact != ContactHit {
				s.P[i].Contact = c
			}
		}
	}
	for k := range n {
		if struck[k] {
			applyStrikes(s, &attackers, &contact, k, random)
		}
	}
	for i := range n {
		if grab[i] == nobody {
			continue
		}
		hold, def := &s.P[i], &s.P[grab[i]]
		hold.Action, hold.ActionFrame, hold.VX = ActThrowHold, 0, 0
		def.Action, def.ActionFrame, def.Stun, def.VX = ActGrabbed, 0, 0, 0
		def.Move, def.Contact, def.Crouching = gamedata.MoveNone, ContactNone, 0
		if brawl(s) {
			hold.Other, def.Other = uint8(grab[i]), uint8(i)
		}
		clearBuffer(def)
	}
}

// resolveGrabs returns whom each player catches on this frame. A strike beats a grab that connects
// on the same frame, two who grab each other break apart, and the nearest of several gets the victim.
func resolveGrabs(s *State, struck *[MaxPlayers]bool) (grab [MaxPlayers]int) {
	n := int(s.N)
	for i := range grab {
		grab[i] = nobody
	}
	gap := func(i, k int) int32 { d := s.P[i].X - s.P[k].X; return max(d, -d) }
	for i := range n {
		for d := 1; d < n; d++ { // starting with the next player, so that no slot is favoured in a tie
			k := (i + d) % n
			if !out(&s.P[i]) && !out(&s.P[k]) && !struck[i] && !struck[k] && grabs(&s.P[i], &s.P[k]) &&
				(grab[i] == nobody || gap(i, k) < gap(i, grab[i])) {
				grab[i] = k
			}
		}
	}
	wanted := grab
	for i := range n {
		k := wanted[i]
		if k == nobody {
			continue
		}
		if wanted[k] == i {
			if i < k {
				throwTech(&s.P[i], &s.P[k])
			}
			grab[i] = nobody
			continue
		}
		mutual := wanted[k] != nobody && wanted[wanted[k]] == k
		for d := 1; d < n; d++ {
			o := (i + d) % n
			nearer := o != k && wanted[o] == k && (gap(o, k) < gap(i, k) || gap(o, k) == gap(i, k) && (o-k+n)%n < (i-k+n)%n)
			if mutual || nearer || wanted[o] == i { // whoever is caught catches nobody
				grab[i] = nobody
			}
		}
	}
	return grab
}

// applyStrikes deals player k all strikes that reached them on this frame.
func applyStrikes(s *State, attackers *[MaxPlayers]Player, contact *[MaxPlayers][MaxPlayers]uint8, k int, random uint64) {
	r := &gamedata.Data.Rules
	def := &s.P[k]
	var hits uint8
	var damage, chip, push, pull int32
	var hitstun, blockstun uint16
	for i := range attackers[:s.N] {
		c := contact[i][k]
		if c == ContactNone {
			continue
		}
		att := &attackers[i]
		m, dir := currentMove(att), -awayFrom(att, &attackers[k])
		speed := m.KnockbackHit
		if c == ContactBlocked {
			speed = m.KnockbackBlock
			chip += m.Damage * r.BlockDamagePercent / 100
			blockstun = max(blockstun, m.Blockstun)
		} else {
			hits++
			damage += m.Damage + spread(m, random)
			hitstun = max(hitstun, m.Hitstun)
		}
		push, pull = max(push, dir*speed), min(pull, dir*speed)
	}
	def.ActionFrame, def.Move, def.Contact = 0, gamedata.MoveNone, ContactNone
	def.VX = push + pull // blows from both sides cancel out
	if chip > 0 || hits == 0 {
		def.Health = max(1, def.Health-chip) // a block costs a little health, but never the round
	}
	if hits == 0 {
		def.Action, def.Stun = ActBlockstun, blockstun
		return
	}
	def.Health = max(0, def.Health-damage)
	def.Action, def.Stun, def.Crouching = ActHitstun, hitstun, 0
	if airborne(def) {
		def.VY = r.AirHitVelocity
	}
	if !brawl(s) {
		return
	}
	switch def.Hits += hits; {
	case out(def):
		fall(def)
	case def.Hits >= r.ComboLimit && !airborne(def): // several rivals could else hold one forever
		def.Action, def.Stun = ActKnockdown, r.AirHitKnockdown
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
	if p.Safe > 0 {
		return true
	}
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
