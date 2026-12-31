// Command webtools writes the fixtures that the browser client's tests compare against:
// every wire message as encoded by internal/proto, and match traces as simulated natively.
package main

import (
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/proto"
	"streetchampion/internal/sim"
)

func main() {
	out := flag.String("out", "web/test/fixtures", "directory to write to")
	flag.Parse()
	if err := run(*out); err != nil {
		fmt.Fprintln(os.Stderr, "webtools:", err)
		os.Exit(1)
	}
}

func run(dir string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	for name, v := range map[string]any{"proto.json": messages(), "sim.json": traces()} {
		b, err := json.MarshalIndent(v, "", " ")
		if err != nil {
			return err
		}
		if err := os.WriteFile(filepath.Join(dir, name), append(b, '\n'), 0o644); err != nil {
			return err
		}
	}
	return nil
}

func hex64(v uint64) string { return fmt.Sprintf("%016x", v) }

type message struct {
	Name string `json:"name"`
	Hex  string `json:"hex"`
	Want any    `json:"want"`
}

type object = map[string]any

func messages() object {
	s, err := sim.NewMatch(0xfedcba9876543210, []uint8{1, 0})
	if err != nil {
		panic(err)
	}
	for f := range 400 {
		s = sim.Step(s, random(uint32(f), 7, 2))
	}
	sum := sim.Checksum(s)
	snap := proto.Snapshot{Frame: 70000, Checksum: 0x8123456789abcdef, Count: 8, Players: 2}
	history := make([]object, 0, proto.History)
	for i := range snap.History {
		a := proto.Applied{In: random(uint32(i), 3, 2), Source: [sim.MaxPlayers]uint8{uint8(i % 3), uint8((i + 1) % 3)}}
		a.In.Forfeit = uint8(i % 4)
		snap.History[i] = a
		history = append(history, object{
			"b0": a.In.P[0].Buttons, "m0": a.In.P[0].Move, "b1": a.In.P[1].Buttons, "m1": a.In.P[1].Move,
			"forfeit": a.In.Forfeit, "source": []int{int(a.Source[0]), int(a.Source[1])},
		})
	}
	start := proto.MatchStart{Resumed: true, Slot: 1, Chars: [sim.MaxPlayers]uint8{1, 0}, Players: 2, Seed: 0xfedcba9876543210,
		Frame: 1234, TickNanos: 16666666, InputDelay: 3, RoomID: [8]byte{1, 2, 3, 4, 5, 6, 7, 0xff}}
	h := func(b []byte) string { return hex.EncodeToString(b) }
	server := []message{
		{"snapshot", h(proto.AppendSnapshot(nil, &snap)), object{"type": proto.TypeSnapshot, "frame": snap.Frame,
			"checksum": hex64(snap.Checksum), "count": snap.Count, "history": history}},
		{"matchStart", h(proto.AppendMatchStart(nil, &start)), object{"type": proto.TypeMatchStart, "resumed": true, "slot": 1,
			"chars": []int{1, 0}, "seed": hex64(start.Seed), "frame": start.Frame, "tickNanos": start.TickNanos, "inputDelay": 3,
			"roomID": "01020304050607ff"}},
		{"fullState", h(proto.AppendFullState(nil, proto.FullResync, sum, &s)), object{"type": proto.TypeFullState,
			"reason": proto.FullResync, "checksum": hex64(sum), "state": describe(&s)}},
		{"pong", h(proto.AppendPong(nil, 9, 1<<40+5, 77)), object{"type": proto.TypePong, "seq": 9, "time": 1<<40 + 5, "frame": 77}},
		{"error", h(proto.AppendError(nil, proto.CodeUnknownMove, "unknown move or button")), object{"type": proto.TypeError,
			"code": proto.CodeUnknownMove, "text": "unknown move or button"}},
		{"matchEnd", h(proto.AppendMatchEnd(nil, proto.EndShutdown, sim.ResultP2, 4321, 0xf00000000000000d)), object{
			"type": proto.TypeMatchEnd, "reason": proto.EndShutdown, "result": sim.ResultP2, "frame": 4321, "checksum": "f00000000000000d"}},
		{"notice", h(proto.AppendNotice(nil, proto.NoticePeerReturned, 1)), object{"type": proto.TypeNotice,
			"code": proto.NoticePeerReturned, "slot": 1}},
		{"names", h(proto.AppendNames(nil, []string{"ANA-2 O'NEIL", ""})), object{"type": proto.TypeNames, "names": []string{"ANA-2 O'NEIL", ""}}},
	}
	server = append(server, brawlMessages()...)
	client := []message{
		{"begin", h(proto.AppendBegin(nil)), object{}},
		{"input", h(proto.AppendInput(nil, 70001, sim.Input{Buttons: sim.BtnDown | sim.BtnBlock, Move: gamedata.MoveHeavyKick})),
			object{"frame": 70001, "buttons": 24, "move": 4}},
		{"report", h(proto.AppendChecksumReport(nil, 640, []uint64{1, 0xffffffffffffffff, 0x8123456789abcdef})),
			object{"first": 640, "sums": []string{hex64(1), "ffffffffffffffff", "8123456789abcdef"}}},
		{"ping", h(proto.AppendPing(nil, 3, 1<<40+5)), object{"seq": 3, "time": 1<<40 + 5}},
	}
	return object{"server": server, "client": client}
}

// brawlMessages are those that look different with more than two players.
func brawlMessages() (out []message) {
	for n := 3; n <= sim.MaxPlayers; n++ {
		chars := [sim.MaxPlayers]uint8{5, 2, 4, 3}
		s, err := sim.NewMatch(77, chars[:n])
		if err != nil {
			panic(err)
		}
		for f := range 500 {
			s = sim.Step(s, random(uint32(f), 5, n))
		}
		sum := sim.Checksum(s)
		snap := proto.Snapshot{Frame: 9, Checksum: sum, Count: 8, Players: uint8(n)}
		history := make([]object, 0, proto.History)
		for i := range snap.History {
			a := proto.Applied{In: random(uint32(i), 3, n)}
			a.In.Forfeit = uint8(1<<n-1-i) & (1<<n - 1)
			e := object{"forfeit": a.In.Forfeit}
			source := make([]int, n)
			for k := range n {
				a.Source[k] = uint8((i + k) % 3)
				source[k] = int(a.Source[k])
				e[fmt.Sprint("b", k)], e[fmt.Sprint("m", k)] = a.In.P[k].Buttons, a.In.P[k].Move
			}
			e["source"] = source
			snap.History[i] = a
			history = append(history, e)
		}
		start := proto.MatchStart{Slot: uint8(n - 1), Chars: chars, Players: uint8(n), Seed: 77, TickNanos: 16666666, InputDelay: 3, RoomID: [8]byte{9}}
		h := func(b []byte) string { return hex.EncodeToString(b) }
		names := []string{"ANA", "", "B-3", "CLEO"}[:n]
		lobby := proto.Lobby{You: uint8(n - 1), Starting: n == 3, Seconds: 4, Fighting: 2}
		members := make([]object, 0, n)
		for k, name := range names {
			lobby.Members = append(lobby.Members, proto.LobbyMember{Char: chars[k], Name: name})
			members = append(members, object{"char": chars[k], "name": name})
		}
		out = append(out,
			message{fmt.Sprint("snapshot", n), h(proto.AppendSnapshot(nil, &snap)), object{"type": proto.TypeSnapshot, "frame": 9,
				"checksum": hex64(sum), "count": 8, "history": history}},
			message{fmt.Sprint("matchStart", n), h(proto.AppendMatchStart(nil, &start)), object{"type": proto.TypeMatchStart, "resumed": false,
				"slot": n - 1, "chars": ints(chars[:n]), "seed": hex64(77), "frame": 0, "tickNanos": 16666666, "inputDelay": 3, "roomID": "0900000000000000"}},
			message{fmt.Sprint("fullState", n), h(proto.AppendFullState(nil, proto.FullPeriodic, sum, &s)), object{"type": proto.TypeFullState,
				"reason": proto.FullPeriodic, "checksum": hex64(sum), "state": describe(&s)}},
			message{fmt.Sprint("names", n), h(proto.AppendNames(nil, names)), object{"type": proto.TypeNames, "names": names}},
			message{fmt.Sprint("matchEnd", n), h(proto.AppendMatchEnd(nil, proto.EndFinished, 1<<(n-1), 60, sum)), object{
				"type": proto.TypeMatchEnd, "reason": proto.EndFinished, "result": 1 << (n - 1), "frame": 60, "checksum": hex64(sum)}},
			message{fmt.Sprint("lobby", n), h(proto.AppendLobby(nil, &lobby)), object{"type": proto.TypeLobby, "you": n - 1, "starting": n == 3,
				"seconds": 4, "fighting": 2, "members": members}})
	}
	return out
}

func ints(b []uint8) []int { // JSON would write bytes as base64
	out := make([]int, len(b))
	for i, c := range b {
		out[i] = int(c)
	}
	return out
}

func describe(s *sim.State) object {
	players := make([]object, 0, s.N)
	for i := range s.P[:s.N] {
		p := &s.P[i]
		player := object{
			"x": p.X, "y": p.Y, "vx": p.VX, "vy": p.VY, "health": p.Health, "actionFrame": p.ActionFrame, "stun": p.Stun,
			"char": p.Char, "facing": p.Facing, "action": p.Action, "move": p.Move, "contact": p.Contact, "crouching": p.Crouching,
			"prevMove": p.PrevMove, "bufMove": p.BufMove, "bufTimer": p.BufTimer, "wins": p.Wins,
		}
		if s.N > 2 {
			player["other"], player["hits"], player["safe"] = p.Other, p.Hits, p.Safe
		}
		players = append(players, player)
	}
	return object{"frame": s.Frame, "roundTimer": s.RoundTimer, "phaseTimer": s.PhaseTimer, "phase": s.Phase,
		"round": s.Round, "roundResult": s.RoundResult, "matchResult": s.MatchResult, "p": players}
}

type trace struct {
	Name     string            `json:"name"`
	Seed     string            `json:"seed"`
	Chars    []int             `json:"chars"`
	Salt     uint64            `json:"salt"`
	Forfeits map[string]uint8  `json:"forfeits"`
	Every    int               `json:"every"`
	Frames   uint32            `json:"frames"`
	Sums     []string          `json:"sums"`   // after every Every frames
	Digest   string            `json:"digest"` // folds every frame's checksum
	Actions  map[string]uint32 `json:"actions"`
}

func traces() []trace {
	var out []trace
	for i, chars := range [][]uint8{{0, 1}, {1, 0}, {0, 0}, {1, 1}, {2, 3}, {4, 5}, {3, 1}} {
		out = append(out, play(fmt.Sprintf("random_%d%d", chars[0], chars[1]), 0x9e3779b97f4a7c15*uint64(i+1), chars, uint64(i)+11, nil))
	}
	out = append(out, play("guard", 6, []uint8{1, 0}, guardSalt, nil))
	out = append(out, play("forfeit", 5, []uint8{0, 1}, 21, map[uint32]uint8{30: 1, 700: 2}))
	out = append(out, play("three", 31, []uint8{2, 1, 3}, 32, nil))
	return append(out, play("four", 41, []uint8{5, 0, 4, 3}, 43, map[uint32]uint8{400: 8, 900: 2}))
}

func play(name string, seed uint64, chars []uint8, salt uint64, forfeits map[uint32]uint8) trace {
	s, err := sim.NewMatch(seed, chars)
	if err != nil {
		panic(err)
	}
	t := trace{Name: name, Seed: hex64(seed), Chars: ints(chars), Salt: salt, Every: 60, Forfeits: map[string]uint8{}, Actions: map[string]uint32{}}
	digest := uint64(0xcbf29ce484222325)
	for s.Phase != sim.PhaseMatchEnd {
		f := s.Frame
		in := random(f, salt, len(chars))
		in.Forfeit = forfeits[f]
		if in.Forfeit != 0 {
			t.Forfeits[fmt.Sprint(f)] = in.Forfeit
		}
		s = sim.Step(s, in)
		sum := sim.Checksum(s)
		digest = (digest ^ sum) * 0x100000001b3
		if s.Frame%uint32(t.Every) == 0 {
			t.Sums = append(t.Sums, hex64(sum))
		}
		for i := range chars {
			t.Actions[fmt.Sprint(s.P[i].Action)]++
		}
	}
	t.Frames, t.Digest = s.Frame, hex64(digest)
	return t
}

// guardSalt makes player 1 block and tech throws, which random inputs almost never do.
const guardSalt = 99

// random is the input script; web/test/helpers.mjs has the same function.
func random(frame uint32, salt uint64, players int) sim.FrameInputs {
	var in sim.FrameInputs
	for i := range players {
		v := mix(uint64(frame/7)*4 + uint64(i) + salt<<32)
		toward := sim.BtnRight
		if i%2 == 1 {
			toward = sim.BtnLeft
		}
		if v%4 < 2 {
			in.P[i].Buttons = toward
		} else {
			in.P[i].Buttons = uint8(v>>8) & sim.BtnMask
		}
		if frame%7 < 4 {
			in.P[i].Move = uint8(v >> 16 % uint64(gamedata.MoveCount))
		}
	}
	if salt == guardSalt {
		in.P[0] = sim.Input{Buttons: sim.BtnBlock | uint8(frame/40%2)*sim.BtnDown}
		if frame/300%2 == 1 { // both walk in and grab together
			grab := uint8(frame/6%2) * gamedata.MoveThrow
			in.P[0] = sim.Input{Buttons: sim.BtnRight, Move: grab}
			in.P[1] = sim.Input{Buttons: sim.BtnLeft, Move: grab}
		}
	}
	return in
}

func mix(z uint64) uint64 {
	z += 0x9e3779b97f4a7c15
	z = (z ^ z>>30) * 0xbf58476d1ce4e5b9
	z = (z ^ z>>27) * 0x94d049bb133111eb
	return z ^ z>>31
}
