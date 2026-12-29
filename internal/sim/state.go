// Package sim is the deterministic fighting-game simulation.
//
// It is pure: no I/O, clocks, goroutines, floats or maps. Everything that influences the
// result is in State or FrameInputs, plus the read-only tables in gamedata.
package sim

import (
	"errors"

	"streetchampion/internal/gamedata"
)

// Button bits. Moves are not buttons: they are named by move ID.
const (
	BtnLeft uint8 = 1 << iota
	BtnRight
	BtnUp
	BtnDown
	BtnBlock
	BtnMask = 1<<iota - 1
)

// Input is one player's input for one frame.
type Input struct {
	Buttons uint8
	Move    uint8 // gamedata.Move*; starting a move needs a change of this value
}

// Valid reports whether the input uses only known buttons and move IDs.
func (in Input) Valid() bool {
	return in.Buttons&^BtnMask == 0 && in.Move < gamedata.MoveCount
}

// FrameInputs is everything external that affects one frame.
type FrameInputs struct {
	P       [2]Input
	Forfeit uint8 // bit i: the server rules that player i forfeits the current round
}

// Match phases.
const (
	PhaseIntro uint8 = iota
	PhaseFight
	PhaseRoundEnd
	PhaseMatchEnd
)

// Results, for rounds and matches. ResultDraw is the union of both players' bits.
const (
	ResultNone uint8 = 0
	ResultP1   uint8 = 1
	ResultP2   uint8 = 2
	ResultDraw uint8 = 3
)

// Fighter actions.
const (
	ActIdle uint8 = iota
	ActWalk
	ActCrouch
	ActBlock
	ActAir
	ActLanding
	ActMove
	ActHitstun
	ActBlockstun
	ActKnockdown
	ActThrowHold
	ActGrabbed
	ActThrowTech
)

// Outcome of the current move, in Player.Contact.
const (
	ContactNone uint8 = iota
	ContactHit
	ContactBlocked
)

// Player is one fighter. Positions are subpixels (gamedata.Sub per pixel), speeds are
// subpixels per frame, and Y points up from the ground.
type Player struct {
	X, Y, VX, VY int32
	Health       int32
	ActionFrame  uint16 // frames since the current move or throw hold began
	Stun         uint16 // frames until control returns
	Char         uint8
	Facing       int8 // 1 right, -1 left
	Action       uint8
	Move         uint8
	Contact      uint8
	Crouching    uint8
	PrevMove     uint8 // move ID of the previous frame's input, for edge detection
	BufMove      uint8 // buffered press
	BufTimer     uint8
	Wins         uint8
}

// State is the complete match state: a plain value of integers and fixed-size arrays.
// Adding or changing a field also requires updating the codec and the coverage tests.
type State struct {
	RNG         uint64
	Frame       uint32 // frames simulated so far, i.e. the next frame to simulate
	RoundTimer  uint16
	PhaseTimer  uint16
	Phase       uint8
	Round       uint8 // from 1
	RoundResult uint8 // result of the last finished round
	MatchResult uint8
	P           [2]Player
}

// NewMatch returns the state before frame 0.
func NewMatch(seed uint64, chars [2]uint8) (State, error) {
	var s State
	for i, c := range chars {
		if int(c) >= len(gamedata.Data.Characters) {
			return State{}, errors.New("sim: unknown character")
		}
		s.P[i].Char = c
	}
	s.RNG = seed
	startRound(&s, 1)
	return s, nil
}

func startRound(s *State, round uint8) {
	r := &gamedata.Data.Rules
	s.Phase = PhaseIntro
	s.PhaseTimer = r.IntroFrames
	s.RoundTimer = r.RoundFrames
	s.Round = round
	for i := range s.P {
		p := &s.P[i]
		*p = Player{
			X:        r.StartX[i],
			Health:   character(p).Health,
			Char:     p.Char,
			Facing:   int8(1 - 2*i),
			PrevMove: p.PrevMove,
			Wins:     p.Wins,
		}
	}
}

func character(p *Player) *gamedata.Character { return &gamedata.Data.Characters[p.Char] }

func currentMove(p *Player) *gamedata.Move { return &character(p).Moves[p.Move] }

func airborne(p *Player) bool { return p.Y > 0 || p.VY > 0 }
