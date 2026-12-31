// Package gamedata holds the versioned move and rules data. The JSON is embedded in the
// binary, strictly validated once when the package initialises, and compiled into integer
// tables that are read-only from then on.
package gamedata

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"slices"
)

// SchemaVersion is the only data schema this build understands.
const SchemaVersion = 1

// Sub is the number of subpixels in one pixel.
const Sub = 256

// Move IDs. They are wire values: never renumber them.
const (
	MoveNone uint8 = iota
	MoveLightPunch
	MoveHeavyPunch
	MoveLightKick
	MoveHeavyKick
	MoveThrow
	MoveCount // number of move IDs, including MoveNone
)

var moveNames = [MoveCount]string{"none", "light_punch", "heavy_punch", "light_kick", "heavy_kick", "throw"}

// MoveName returns the data name of a move ID.
func MoveName(id uint8) string {
	if id >= MoveCount {
		return "unknown"
	}
	return moveNames[id]
}

// MaxBoxes is the most hitboxes, or hurtboxes, one frame may have.
const MaxBoxes = 4

// Guard says which block stance stops a strike.
type Guard uint8

const (
	GuardAny  Guard = iota
	GuardLow        // must be blocked crouching
	GuardHigh       // must be blocked standing
)

// CancelOn says what a cancel window requires of the current move.
type CancelOn uint8

const (
	CancelNever CancelOn = iota
	CancelAlways
	CancelContact // hit or blocked
	CancelHit
)

// Box is an axis-aligned box in subpixels relative to the fighter's origin, facing right.
type Box struct{ X0, Y0, X1, Y1 int32 }

// BoxSet is a fixed-capacity list of boxes.
type BoxSet struct {
	N   uint8
	Box [MaxBoxes]Box
}

// Frame is the box data for one frame of a move.
type Frame struct{ Hurt, Hit BoxSet }

// Move is one compiled move.
type Move struct {
	Throw                        bool
	Guard                        Guard
	AirUsable                    bool
	Startup, Active, Recovery    uint16
	Total                        uint16
	Damage, DamageSpread         int32
	Hitstun, Blockstun           uint16
	KnockbackHit, KnockbackBlock int32
	CancelOn                     CancelOn
	CancelFrom, CancelTo         uint16
	CancelInto                   uint16 // bit n set: may cancel into move n
	Frames                       []Frame
}

// Character is one compiled character.
type Character struct {
	ID, Name              string
	Health                int32
	WalkForward, WalkBack int32
	JumpVelocity          int32
	JumpDrift, Gravity    int32
	PushHalfWidth         int32
	PushHeight            int32
	Stand, Crouch         BoxSet
	Air, Down             BoxSet
	Moves                 [MoveCount]Move
}

// Rules are the match-wide constants. Durations are in frames, distances in subpixels.
type Rules struct {
	ArenaWidth                                      int32
	StartX                                          [2]int32
	RoundsToWin, MaxRounds                          uint8
	RoundFrames, IntroFrames, RoundEndFrames        uint16
	BlockDamagePercent                              int32 // of a strike's damage, dealt through a block
	InputBuffer                                     uint8
	ThrowTechWindow, ThrowTechRecovery, LandingTime uint16
	ThrowTechPushback, Friction, AirHitVelocity     int32
	AirHitKnockdown                                 uint16

	// Formats says what depends on the number of players, which is the index. The fields above
	// describe a duel; three or more fight a brawl, all at once.
	Formats    [MaxPlayers + 1]Format
	ComboLimit uint8 // brawl: hits in a row after which a fighter falls, out of reach
	SafeFrames uint8 // brawl: frames without being hit after getting up, unless one attacks
}

// MaxPlayers is the most that can fight in one match.
const MaxPlayers = 4

// Format is what the number of players changes.
type Format struct {
	Left, Right            int32 // the walls
	StartX                 [MaxPlayers]int32
	RoundsToWin, MaxRounds uint8
	RoundFrames            uint16
}

// Set is a complete, validated data set.
type Set struct {
	Rules      Rules
	Characters []Character
	Hash       uint64 // FNV-1a of the raw JSON; exchanged in the handshake
}

// CharacterID resolves a character's string ID to its index.
func (s *Set) CharacterID(id string) (uint8, bool) {
	for i := range s.Characters {
		if s.Characters[i].ID == id {
			return uint8(i), true
		}
	}
	return 0, false
}

//go:embed data/*.json
var files embed.FS

// characterFiles fixes the character order, which is the wire character ID: append, never reorder.
var characterFiles = [...]string{
	"data/ossa_vane.json", "data/brug_tallow.json", "data/adrian_frost.json",
	"data/lola_sable.json", "data/lucien_grave.json", "data/tess_volt.json",
	"data/noor_vesper.json", "data/eden_ash.json",
}

// Data is the validated embedded data set. The JSON is a build-time constant, so invalid
// data is a build defect: it stops the process at startup, before anything is served.
var Data = mustLoad()

func mustLoad() *Set {
	read := func(name string) []byte {
		b, err := files.ReadFile(name)
		if err != nil {
			panic("gamedata: " + err.Error())
		}
		return b
	}
	chars := make([][]byte, 0, len(characterFiles))
	for _, name := range characterFiles {
		chars = append(chars, read(name))
	}
	s, err := Load(read("data/rules.json"), chars)
	if err != nil {
		panic("gamedata: " + err.Error())
	}
	return s
}

type jsonRules struct {
	SchemaVersion     int      `json:"schema_version"`
	ArenaWidth        int32    `json:"arena_width"`
	StartX            [2]int32 `json:"start_x"`
	RoundsToWin       int32    `json:"rounds_to_win"`
	MaxRounds         int32    `json:"max_rounds"`
	RoundFrames       int32    `json:"round_frames"`
	IntroFrames       int32    `json:"intro_frames"`
	RoundEndFrames    int32    `json:"round_end_frames"`
	BlockDamage       int32    `json:"block_damage_percent"`
	InputBuffer       int32    `json:"input_buffer_frames"`
	ThrowTechWindow   int32    `json:"throw_tech_window"`
	ThrowTechRecovery int32    `json:"throw_tech_recovery"`
	ThrowTechPushback int32    `json:"throw_tech_pushback"`
	LandingFrames     int32    `json:"landing_frames"`
	Friction          int32    `json:"friction"`
	AirHitVelocity    int32    `json:"air_hit_velocity"`
	AirHitKnockdown   int32    `json:"air_hit_knockdown"`
	Brawl             struct {
		Walls      [2]int32     `json:"walls"`
		ComboLimit int32        `json:"combo_limit"`
		SafeFrames int32        `json:"safe_frames"`
		Sizes      []jsonFormat `json:"sizes"` // for three players, then for four
	} `json:"brawl"`
}

type jsonFormat struct {
	StartX      []int32 `json:"start_x"`
	RoundsToWin int32   `json:"rounds_to_win"`
	MaxRounds   int32   `json:"max_rounds"`
	RoundFrames int32   `json:"round_frames"`
}

type jsonBox [4]int32

type jsonFrames struct {
	From int32     `json:"from"`
	To   int32     `json:"to"`
	Hurt []jsonBox `json:"hurt"`
	Hit  []jsonBox `json:"hit"`
}

type jsonCancel struct {
	From int32    `json:"from"`
	To   int32    `json:"to"`
	On   string   `json:"on"`
	Into []string `json:"into"`
}

type jsonMove struct {
	ID             string       `json:"id"`
	Kind           string       `json:"kind"`
	Guard          string       `json:"guard"`
	AirUsable      bool         `json:"air_usable"`
	Startup        int32        `json:"startup"`
	Active         int32        `json:"active"`
	Recovery       int32        `json:"recovery"`
	Damage         int32        `json:"damage"`
	DamageSpread   int32        `json:"damage_spread"`
	Hitstun        int32        `json:"hitstun"`
	Blockstun      int32        `json:"blockstun"`
	KnockbackHit   int32        `json:"knockback_hit"`
	KnockbackBlock int32        `json:"knockback_block"`
	Cancel         *jsonCancel  `json:"cancel"`
	Frames         []jsonFrames `json:"frames"`
}

type jsonCharacter struct {
	SchemaVersion int        `json:"schema_version"`
	ID            string     `json:"id"`
	Name          string     `json:"name"`
	Blurb         string     `json:"blurb"`
	Health        int32      `json:"health"`
	WalkForward   int32      `json:"walk_forward"`
	WalkBack      int32      `json:"walk_back"`
	JumpVelocity  int32      `json:"jump_velocity"`
	JumpDrift     int32      `json:"jump_drift"`
	Gravity       int32      `json:"gravity"`
	PushHalfWidth int32      `json:"push_half_width"`
	PushHeight    int32      `json:"push_height"`
	StandHurt     []jsonBox  `json:"stand_hurt"`
	CrouchHurt    []jsonBox  `json:"crouch_hurt"`
	AirHurt       []jsonBox  `json:"air_hurt"`
	DownHurt      []jsonBox  `json:"down_hurt"`
	Moves         []jsonMove `json:"moves"`
}

// Load parses, validates and compiles a data set.
func Load(rules []byte, characters [][]byte) (*Set, error) {
	s := &Set{Characters: make([]Character, 0, len(characters)), Hash: fnv(rules)}
	var jr jsonRules
	if err := decode(rules, &jr); err != nil {
		return nil, fmt.Errorf("rules: %w", err)
	}
	r, err := compileRules(&jr)
	if err != nil {
		return nil, fmt.Errorf("rules: %w", err)
	}
	s.Rules = r
	if len(characters) == 0 || len(characters) > 255 {
		return nil, errors.New("need between 1 and 255 characters")
	}
	for i, raw := range characters {
		var jc jsonCharacter
		if err := decode(raw, &jc); err != nil {
			return nil, fmt.Errorf("character %d: %w", i, err)
		}
		c, err := compileCharacter(&jc)
		if err != nil {
			return nil, fmt.Errorf("character %q: %w", jc.ID, err)
		}
		if _, dup := s.CharacterID(c.ID); dup {
			return nil, fmt.Errorf("duplicate character %q", c.ID)
		}
		s.Characters = append(s.Characters, c)
		s.Hash = (s.Hash ^ fnv(raw)) * 0x100000001b3
	}
	return s, nil
}

func fnv(b []byte) uint64 {
	h := uint64(0xcbf29ce484222325)
	for _, c := range b {
		h = (h ^ uint64(c)) * 0x100000001b3
	}
	return h
}

func decode(raw []byte, v any) error {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if err := d.Decode(v); err != nil {
		return err
	}
	if _, err := d.Token(); err != io.EOF {
		return errors.New("trailing data")
	}
	return nil
}

// checker collects the first out-of-range value.
type checker struct{ err error }

func (c *checker) in(name string, v, lo, hi int32) {
	if c.err == nil && (v < lo || v > hi) {
		c.err = fmt.Errorf("%s = %d, want %d..%d", name, v, lo, hi)
	}
}

func (c *checker) version(v int) {
	if c.err == nil && v != SchemaVersion {
		c.err = fmt.Errorf("schema_version = %d, this build supports %d", v, SchemaVersion)
	}
}

// The bounds below also guarantee that int32 positions and uint16 timers cannot overflow.
const (
	maxDuration = 600
	maxSpeed    = 20 * Sub
	maxExtent   = 400
)

func compileRules(j *jsonRules) (Rules, error) {
	var c checker
	c.version(j.SchemaVersion)
	c.in("arena_width", j.ArenaWidth, 200, 4000)
	c.in("start_x[0]", j.StartX[0], 0, j.ArenaWidth)
	c.in("start_x[1]", j.StartX[1], j.StartX[0]+1, j.ArenaWidth)
	c.in("rounds_to_win", j.RoundsToWin, 1, 5)
	c.in("max_rounds", j.MaxRounds, 2*j.RoundsToWin-1, 20)
	c.in("round_frames", j.RoundFrames, 60, 60000)
	c.in("intro_frames", j.IntroFrames, 1, maxDuration)
	c.in("round_end_frames", j.RoundEndFrames, 1, maxDuration)
	c.in("block_damage_percent", j.BlockDamage, 0, 100)
	c.in("input_buffer_frames", j.InputBuffer, 1, 30)
	c.in("throw_tech_window", j.ThrowTechWindow, 1, 60)
	c.in("throw_tech_recovery", j.ThrowTechRecovery, 1, maxDuration)
	c.in("throw_tech_pushback", j.ThrowTechPushback, 0, maxSpeed)
	c.in("landing_frames", j.LandingFrames, 1, maxDuration)
	c.in("friction", j.Friction, 1, maxSpeed)
	c.in("air_hit_velocity", j.AirHitVelocity, 1, maxSpeed)
	c.in("air_hit_knockdown", j.AirHitKnockdown, 1, maxDuration)
	formats := compileFormats(&c, j)
	return Rules{
		Formats: formats, ComboLimit: uint8(j.Brawl.ComboLimit), SafeFrames: uint8(j.Brawl.SafeFrames),
		ArenaWidth: j.ArenaWidth * Sub, StartX: [2]int32{j.StartX[0] * Sub, j.StartX[1] * Sub},
		RoundsToWin: uint8(j.RoundsToWin), MaxRounds: uint8(j.MaxRounds), RoundFrames: uint16(j.RoundFrames),
		IntroFrames: uint16(j.IntroFrames), RoundEndFrames: uint16(j.RoundEndFrames),
		BlockDamagePercent: j.BlockDamage, InputBuffer: uint8(j.InputBuffer), ThrowTechWindow: uint16(j.ThrowTechWindow),
		ThrowTechRecovery: uint16(j.ThrowTechRecovery), LandingTime: uint16(j.LandingFrames),
		ThrowTechPushback: j.ThrowTechPushback, Friction: j.Friction,
		AirHitVelocity: j.AirHitVelocity, AirHitKnockdown: uint16(j.AirHitKnockdown),
	}, c.err
}

func compileFormats(c *checker, j *jsonRules) (out [MaxPlayers + 1]Format) {
	b := &j.Brawl
	out[2] = Format{Right: j.ArenaWidth * Sub, StartX: [MaxPlayers]int32{j.StartX[0] * Sub, j.StartX[1] * Sub},
		RoundsToWin: uint8(j.RoundsToWin), MaxRounds: uint8(j.MaxRounds), RoundFrames: uint16(j.RoundFrames)}
	c.in("brawl.walls[0]", b.Walls[0], 0, j.ArenaWidth)
	c.in("brawl.walls[1]", b.Walls[1], b.Walls[0]+200, j.ArenaWidth)
	c.in("brawl.combo_limit", b.ComboLimit, 2, 100)
	c.in("brawl.safe_frames", b.SafeFrames, 0, 200)
	c.in("brawl.sizes", int32(len(b.Sizes)), MaxPlayers-2, MaxPlayers-2)
	if c.err != nil {
		return out
	}
	for i, f := range b.Sizes {
		n := int32(i + 3)
		c.in("brawl.start_x", int32(len(f.StartX)), n, n)
		c.in("brawl.rounds_to_win", f.RoundsToWin, 1, 5)
		c.in("brawl.max_rounds", f.MaxRounds, n*(f.RoundsToWin-1)+1, 20) // enough for somebody to win
		c.in("brawl.round_frames", f.RoundFrames, 60, 60000)
		if c.err != nil {
			return out
		}
		o := Format{Left: b.Walls[0] * Sub, Right: b.Walls[1] * Sub,
			RoundsToWin: uint8(f.RoundsToWin), MaxRounds: uint8(f.MaxRounds), RoundFrames: uint16(f.RoundFrames)}
		for k, x := range f.StartX {
			c.in("brawl.start_x", x, b.Walls[0], b.Walls[1])
			o.StartX[k] = x * Sub
		}
		out[n] = o
	}
	return out
}

func compileBoxes(name string, in []jsonBox, need bool) (BoxSet, error) {
	var out BoxSet
	if need && len(in) == 0 {
		return out, fmt.Errorf("%s: at least one box required", name)
	}
	if len(in) > MaxBoxes {
		return out, fmt.Errorf("%s: %d boxes, limit is %d", name, len(in), MaxBoxes)
	}
	var c checker
	for i, b := range in {
		c.in(name+" x", b[0], -maxExtent, maxExtent)
		c.in(name+" y", b[1], -maxExtent, maxExtent)
		c.in(name+" w", b[2], 1, maxExtent)
		c.in(name+" h", b[3], 1, maxExtent)
		out.Box[i] = Box{b[0] * Sub, b[1] * Sub, (b[0] + b[2]) * Sub, (b[1] + b[3]) * Sub}
	}
	out.N = uint8(len(in))
	return out, c.err
}

func compileCharacter(j *jsonCharacter) (Character, error) {
	var c checker
	c.version(j.SchemaVersion)
	if j.ID == "" || j.Name == "" {
		return Character{}, errors.New("id and name are required")
	}
	c.in("health", j.Health, 1, 30000)
	c.in("walk_forward", j.WalkForward, 1, maxSpeed)
	c.in("walk_back", j.WalkBack, 1, maxSpeed)
	c.in("jump_velocity", j.JumpVelocity, 1, maxSpeed)
	c.in("jump_drift", j.JumpDrift, 0, maxSpeed)
	c.in("gravity", j.Gravity, 1, maxSpeed)
	c.in("push_half_width", j.PushHalfWidth, 1, 60)
	c.in("push_height", j.PushHeight, 1, maxExtent)
	if c.err != nil {
		return Character{}, c.err
	}
	out := Character{
		ID: j.ID, Name: j.Name, Health: j.Health, WalkForward: j.WalkForward, WalkBack: j.WalkBack,
		JumpVelocity: j.JumpVelocity, JumpDrift: j.JumpDrift, Gravity: j.Gravity,
		PushHalfWidth: j.PushHalfWidth * Sub, PushHeight: j.PushHeight * Sub,
	}
	for _, b := range []struct {
		name string
		in   []jsonBox
		out  *BoxSet
	}{
		{"stand_hurt", j.StandHurt, &out.Stand}, {"crouch_hurt", j.CrouchHurt, &out.Crouch},
		{"air_hurt", j.AirHurt, &out.Air}, {"down_hurt", j.DownHurt, &out.Down},
	} {
		var err error
		if *b.out, err = compileBoxes(b.name, b.in, true); err != nil {
			return Character{}, err
		}
	}
	for i := range j.Moves {
		id, ok := moveID(j.Moves[i].ID)
		if !ok {
			return Character{}, fmt.Errorf("unknown move %q", j.Moves[i].ID)
		}
		if out.Moves[id].Total != 0 {
			return Character{}, fmt.Errorf("duplicate move %q", j.Moves[i].ID)
		}
		m, err := compileMove(&j.Moves[i])
		if err != nil {
			return Character{}, fmt.Errorf("move %q: %w", j.Moves[i].ID, err)
		}
		if m.Throw != (id == MoveThrow) {
			return Character{}, fmt.Errorf("move %q: only \"throw\" may, and must, have kind \"throw\"", j.Moves[i].ID)
		}
		out.Moves[id] = m
	}
	for id := MoveNone + 1; id < MoveCount; id++ {
		if out.Moves[id].Total == 0 {
			return Character{}, fmt.Errorf("missing move %q", moveNames[id])
		}
	}
	return out, checkLoops(&out)
}

func moveID(name string) (uint8, bool) {
	i := slices.Index(moveNames[:], name)
	return uint8(i), i > 0
}

func compileMove(j *jsonMove) (Move, error) {
	var c checker
	c.in("startup", j.Startup, 1, maxDuration)
	c.in("active", j.Active, 1, maxDuration)
	c.in("recovery", j.Recovery, 1, maxDuration)
	c.in("damage", j.Damage, 1, 30000)
	c.in("damage_spread", j.DamageSpread, 0, j.Damage)
	c.in("hitstun", j.Hitstun, 1, maxDuration)
	c.in("blockstun", j.Blockstun, 0, maxDuration)
	c.in("knockback_hit", j.KnockbackHit, 0, maxSpeed)
	c.in("knockback_block", j.KnockbackBlock, 0, maxSpeed)
	if c.err != nil {
		return Move{}, c.err
	}
	total := j.Startup + j.Active + j.Recovery
	m := Move{
		AirUsable: j.AirUsable,
		Startup:   uint16(j.Startup), Active: uint16(j.Active), Recovery: uint16(j.Recovery), Total: uint16(total),
		Damage: j.Damage, DamageSpread: j.DamageSpread,
		Hitstun: uint16(j.Hitstun), Blockstun: uint16(j.Blockstun),
		KnockbackHit: j.KnockbackHit, KnockbackBlock: j.KnockbackBlock,
		Frames: make([]Frame, total),
	}
	switch j.Kind {
	case "strike":
		if j.Blockstun == 0 {
			return Move{}, errors.New("a strike needs blockstun")
		}
	case "throw":
		m.Throw = true
		if j.AirUsable || j.Cancel != nil {
			return Move{}, errors.New("a throw cannot be air_usable or have a cancel")
		}
	default:
		return Move{}, fmt.Errorf("unknown kind %q", j.Kind)
	}
	switch j.Guard {
	case "any":
		m.Guard = GuardAny
	case "low":
		m.Guard = GuardLow
	case "high":
		m.Guard = GuardHigh
	default:
		return Move{}, fmt.Errorf("unknown guard %q", j.Guard)
	}
	if err := compileCancel(j.Cancel, total, &m); err != nil {
		return Move{}, err
	}
	next := int32(0)
	for _, f := range j.Frames {
		if f.From != next || f.To < f.From || f.To >= total {
			return Move{}, fmt.Errorf("frames %d..%d: ranges must cover 0..%d in order, without gaps", f.From, f.To, total-1)
		}
		hurt, err := compileBoxes("hurt", f.Hurt, true)
		if err != nil {
			return Move{}, err
		}
		hit, err := compileBoxes("hit", f.Hit, false)
		if err != nil {
			return Move{}, err
		}
		for i := f.From; i <= f.To; i++ {
			active := i >= j.Startup && i < j.Startup+j.Active
			if active != (hit.N > 0) {
				return Move{}, fmt.Errorf("frame %d: hit boxes must be present on exactly the active frames", i)
			}
			m.Frames[i] = Frame{Hurt: hurt, Hit: hit}
		}
		next = f.To + 1
	}
	if next != total {
		return Move{}, fmt.Errorf("frames end at %d, want %d", next-1, total-1)
	}
	return m, nil
}

func compileCancel(j *jsonCancel, total int32, m *Move) error {
	if j == nil {
		return nil
	}
	var c checker
	c.in("cancel.from", j.From, 1, total-1)
	c.in("cancel.to", j.To, j.From, total-1)
	if c.err != nil {
		return c.err
	}
	switch j.On {
	case "always":
		m.CancelOn = CancelAlways
	case "contact":
		m.CancelOn = CancelContact
	case "hit":
		m.CancelOn = CancelHit
	default:
		return fmt.Errorf("unknown cancel.on %q", j.On)
	}
	m.CancelFrom, m.CancelTo = uint16(j.From), uint16(j.To)
	for _, name := range j.Into {
		id, ok := moveID(name)
		if !ok {
			return fmt.Errorf("cancel into unknown move %q", name)
		}
		m.CancelInto |= 1 << id
	}
	if m.CancelInto == 0 {
		return errors.New("cancel.into is empty")
	}
	return nil
}

// checkLoops rejects data that allows an inescapable loop: a cycle in the cancel graph, or a
// strike whose best possible advantage on hit exceeds the fastest strike's startup.
func checkLoops(c *Character) error {
	fastest := uint16(maxDuration)
	for id := MoveNone + 1; id < MoveCount; id++ {
		if m := &c.Moves[id]; !m.Throw {
			fastest = min(fastest, m.Startup)
		}
	}
	for id := MoveNone + 1; id < MoveCount; id++ {
		m := &c.Moves[id]
		if !m.Throw && m.Hitstun > m.Recovery+1+fastest {
			return fmt.Errorf("move %q: hitstun %d allows an infinite combo (limit %d)", moveNames[id], m.Hitstun, m.Recovery+1+fastest)
		}
		// Reachability by repeated expansion; there are fewer than MoveCount steps.
		reach := m.CancelInto
		for range MoveCount {
			for to := MoveNone + 1; to < MoveCount; to++ {
				if reach&(1<<to) != 0 {
					reach |= c.Moves[to].CancelInto
				}
			}
		}
		if reach&(1<<id) != 0 {
			return fmt.Errorf("move %q: cancel cycle", moveNames[id])
		}
	}
	return nil
}
