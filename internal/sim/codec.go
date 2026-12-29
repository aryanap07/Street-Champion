package sim

import (
	"encoding/binary"
	"errors"

	"streetchampion/internal/gamedata"
)

const (
	playerEncodedSize = 5*4 + 2*2 + 10
	// EncodedSize is the length of the canonical encoding of a State.
	EncodedSize = 8 + 4 + 2*2 + 4 + 2*playerEncodedSize
)

// AppendState appends the canonical encoding: every field, in declaration order, as a
// little-endian integer of its own width. Checksum and the full-state message both use it.
func AppendState(b []byte, s *State) []byte {
	le := binary.LittleEndian
	b = le.AppendUint64(b, s.RNG)
	b = le.AppendUint32(b, s.Frame)
	b = le.AppendUint16(b, s.RoundTimer)
	b = le.AppendUint16(b, s.PhaseTimer)
	b = append(b, s.Phase, s.Round, s.RoundResult, s.MatchResult)
	for i := range s.P {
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
	return b
}

// DecodeState parses a canonical encoding. It checks every value that Step uses as an index,
// so a corrupt payload cannot make a client panic.
func DecodeState(b []byte) (State, error) {
	if len(b) != EncodedSize {
		return State{}, errors.New("sim: wrong state length")
	}
	le := binary.LittleEndian
	s := State{
		RNG: le.Uint64(b), Frame: le.Uint32(b[8:]), RoundTimer: le.Uint16(b[12:]), PhaseTimer: le.Uint16(b[14:]),
		Phase: b[16], Round: b[17], RoundResult: b[18], MatchResult: b[19],
	}
	b = b[20:]
	for i := range s.P {
		p := &s.P[i]
		*p = Player{
			X: int32(le.Uint32(b)), Y: int32(le.Uint32(b[4:])),
			VX: int32(le.Uint32(b[8:])), VY: int32(le.Uint32(b[12:])),
			Health: int32(le.Uint32(b[16:])), ActionFrame: le.Uint16(b[20:]), Stun: le.Uint16(b[22:]),
			Char: b[24], Facing: int8(b[25]), Action: b[26], Move: b[27], Contact: b[28],
			Crouching: b[29], PrevMove: b[30], BufMove: b[31], BufTimer: b[32], Wins: b[33],
		}
		b = b[playerEncodedSize:]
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
	var buf [EncodedSize]byte
	h := uint64(0xcbf29ce484222325)
	for _, c := range AppendState(buf[:0], &s) {
		h = (h ^ uint64(c)) * 0x100000001b3
	}
	return h
}
