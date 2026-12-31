package sim

import (
	"encoding/binary"
	"errors"

	"streetchampion/internal/gamedata"
)

const (
	playerEncodedSize = 5*4 + 2*2 + 10
	brawlEncodedSize  = 3
	headEncodedSize   = 8 + 4 + 2*2 + 4
	// MaxEncodedSize is the length of the longest canonical encoding.
	MaxEncodedSize = headEncodedSize + MaxPlayers*(playerEncodedSize+brawlEncodedSize)
)

// EncodedSize is the length of the canonical encoding of a State of n players. It differs for each
// n, so the number of players need not be written down.
func EncodedSize(n int) int {
	if n > 2 {
		return headEncodedSize + n*(playerEncodedSize+brawlEncodedSize)
	}
	return headEncodedSize + n*playerEncodedSize
}

// AppendState appends the canonical encoding: every field, in declaration order, as a
// little-endian integer of its own width; what only a brawl has comes last. Checksum and the
// full-state message both use it.
func AppendState(b []byte, s *State) []byte {
	le := binary.LittleEndian
	b = le.AppendUint64(b, s.RNG)
	b = le.AppendUint32(b, s.Frame)
	b = le.AppendUint16(b, s.RoundTimer)
	b = le.AppendUint16(b, s.PhaseTimer)
	b = append(b, s.Phase, s.Round, s.RoundResult, s.MatchResult)
	for i := range s.P[:s.N] {
		p := &s.P[i]
		b = le.AppendUint32(b, uint32(p.X))
		b = le.AppendUint32(b, uint32(p.Y))
		b = le.AppendUint32(b, uint32(p.VX))
		b = le.AppendUint32(b, uint32(p.VY))
		b = le.AppendUint32(b, uint32(p.Health))
		b = le.AppendUint16(b, p.ActionFrame)
		b = le.AppendUint16(b, p.Stun)
		b = append(b, p.Char, uint8(p.Facing), p.Action, p.Move, p.Contact, p.Crouching,
			p.PrevMove, p.BufMove, p.BufTimer, p.Wins)
	}
	if brawl(s) {
		for i := range s.P[:s.N] {
			b = append(b, s.P[i].Other, s.P[i].Hits, s.P[i].Safe)
		}
	}
	return b
}

// DecodeState parses a canonical encoding. It checks every value that Step uses as an index,
// so a corrupt payload cannot make a client panic.
func DecodeState(b []byte) (State, error) {
	n := 2
	for n < MaxPlayers && len(b) != EncodedSize(n) {
		n++
	}
	if len(b) != EncodedSize(n) {
		return State{}, errors.New("sim: wrong state length")
	}
	le := binary.LittleEndian
	s := State{
		RNG: le.Uint64(b), Frame: le.Uint32(b[8:]), RoundTimer: le.Uint16(b[12:]), PhaseTimer: le.Uint16(b[14:]),
		Phase: b[16], Round: b[17], RoundResult: b[18], MatchResult: b[19], N: uint8(n),
	}
	extra := b[len(b)-brawlEncodedSize*n:]
	b = b[20:]
	for i := range s.P[:n] {
		p := &s.P[i]
		*p = Player{
			X: int32(le.Uint32(b)), Y: int32(le.Uint32(b[4:])),
			VX: int32(le.Uint32(b[8:])), VY: int32(le.Uint32(b[12:])),
			Health: int32(le.Uint32(b[16:])), ActionFrame: le.Uint16(b[20:]), Stun: le.Uint16(b[22:]),
			Char: b[24], Facing: int8(b[25]), Action: b[26], Move: b[27], Contact: b[28],
			Crouching: b[29], PrevMove: b[30], BufMove: b[31], BufTimer: b[32], Wins: b[33],
		}
		b = b[playerEncodedSize:]
		if n > 2 {
			p.Other, p.Hits, p.Safe = extra[3*i], extra[3*i+1], extra[3*i+2]
			if int(p.Other) >= n {
				return State{}, errors.New("sim: state has an unknown player")
			}
		}
		if int(p.Char) >= len(gamedata.Data.Characters) || p.Move >= gamedata.MoveCount || p.BufMove >= gamedata.MoveCount {
			return State{}, errors.New("sim: state has an unknown character or move")
		}
		if p.Action == ActMove && int(p.ActionFrame) >= len(currentMove(p).Frames) ||
			p.Action == ActThrowHold && p.Move != gamedata.MoveThrow ||
			p.BufTimer > 0 && p.BufMove == gamedata.MoveNone || p.Action > ActThrowTech {
			return State{}, errors.New("sim: state has an impossible action")
		}
	}
	return s, nil
}

// Checksum is FNV-1a 64 over the canonical encoding.
func Checksum(s State) uint64 {
	var buf [MaxEncodedSize]byte
	h := uint64(0xcbf29ce484222325)
	for _, c := range AppendState(buf[:0], &s) {
		h = (h ^ uint64(c)) * 0x100000001b3
	}
	return h
}
