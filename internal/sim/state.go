// Package sim is the deterministic fighting-game simulation.
//
// It is pure: no I/O, clocks, goroutines, floats or maps. Everything that influences the
// result is in State or FrameInputs, plus the read-only tables in gamedata.
package sim

import (
	"errors"

	"streetchampion/internal/gamedata"
)

// MaxPlayers is the most that can fight in one match. Two fight a duel. Three or four fight a
// brawl: everybody against everybody, and the last one standing wins the round.
const MaxPlayers = gamedata.MaxPlayers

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
	P       [MaxPlayers]Input
	Forfeit uint8 // bit i: the server rules that player i forfeits the current round
}

// Match phases.
const (
	PhaseIntro uint8 = iota
	PhaseFight
	PhaseRoundEnd
	PhaseMatchEnd
)

// Results, for rounds and matches: bit i stands for player i. More than one bit is a draw between
// those players; ResultDraw is the draw of a duel.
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

	// Used in a brawl only; zero in a duel.
	Other uint8 // the other side of the current throw hold
	Hits  uint8 // hits taken since this fighter was last free to act
	Safe  uint8 // frames left in which nothing can hit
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
	N           uint8 // players; those beyond are zero
	P           [MaxPlayers]Player
}

// NewMatch returns the state before frame 0 of a match between the given characters.
func NewMatch(seed uint64, chars []uint8) (State, error) {
	var s State
	if len(chars) < 2 || len(chars) > MaxPlayers {
		return State{}, errors.New("sim: a match has two to four players")
	}
	s.N = uint8(len(chars))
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
	f := format(s)
	s.Phase = PhaseIntro
	s.PhaseTimer = gamedata.Data.Rules.IntroFrames
	s.RoundTimer = f.RoundFrames
	s.Round = round
	n := int(s.N)
	places := [MaxPlayers]int{0, 1}
	if brawl(s) {
		places = drawPlaces(s)
	}
	for i := range s.P[:n] {
		p, at := &s.P[i], places[i]
		facing := int8(1)
		if 2*at >= n {
			facing = -1
		}
		*p = Player{
			X:        f.StartX[at],
			Health:   character(p).Health,
			Char:     p.Char,
			Facing:   facing,
			PrevMove: p.PrevMove,
			Wins:     p.Wins,
		}
	}
}

// drawPlaces decides where the fighters of a brawl start. The places in the middle are the hardest,
// so they go to those who have won the most rounds; among equals it is drawn by lot.
func drawPlaces(s *State) (at [MaxPlayers]int) {
	n := int(s.N)
	var luck [MaxPlayers]uint64
	for i := range n {
		s.RNG, luck[i] = nextRandom(s.RNG)
	}
	for i := range n {
		rank := 0 // how many are ahead of player i on the way to the outer places
		for k := range n {
			p, q := &s.P[i], &s.P[k]
			if q.Wins < p.Wins || q.Wins == p.Wins && (luck[k] < luck[i] || luck[k] == luck[i] && k < i) {
				rank++
			}
		}
		at[i] = rank / 2 // from the left and from the right in turn
		if rank%2 == 1 {
			at[i] = n - 1 - rank/2
		}
	}
	return at
}

func format(s *State) *gamedata.Format { return &gamedata.Data.Rules.Formats[s.N] }

func brawl(s *State) bool { return s.N > 2 }

// everyone is the result mask of all players.
func everyone(s *State) uint8 { return 1<<s.N - 1 }

// out reports whether a fighter has been knocked out. In a brawl the round goes on without them.
func out(p *Player) bool { return p.Health <= 0 }

func character(p *Player) *gamedata.Character { return &gamedata.Data.Characters[p.Char] }

func currentMove(p *Player) *gamedata.Move { return &character(p).Moves[p.Move] }

func airborne(p *Player) bool { return p.Y > 0 || p.VY > 0 }
