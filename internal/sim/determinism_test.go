package sim

import (
	"encoding/json"
	"flag"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"

	"streetchampion/internal/gamedata"
)

// randomInputs evolves in: each player changes its input on roughly one frame in eight.
func randomInputs(seed uint64, in FrameInputs) (FrameInputs, uint64) {
	for i := range in.P {
		var v uint64
		seed, v = nextRandom(seed)
		if v&7 != 0 {
			continue
		}
		in.P[i].Buttons = uint8(v>>8) & uint8(v>>16) & BtnMask
		in.P[i].Move = uint8(v >> 24 % uint64(gamedata.MoveCount))
	}
	return in, seed
}

type scenario struct {
	name  string
	chars [2]uint8
	seed  uint64
	n     int
	input func(frame int, prev FrameInputs, seed uint64) (FrameInputs, uint64)
}

func scenarios() []scenario {
	random := func(_ int, in FrameInputs, seed uint64) (FrameInputs, uint64) { return randomInputs(seed, in) }
	// Fighters walk in and repeat a fixed attack pattern.
	brawl := func(f int, _ FrameInputs, seed uint64) (FrameInputs, uint64) {
		var in FrameInputs
		in.P[0].Buttons, in.P[1].Buttons = BtnRight, BtnLeft
		if f%23 < 2 {
			in.P[0].Move = [...]uint8{lp, hp, lk, throw, hk}[f/23%5]
		}
		if f%31 < 2 {
			in.P[1].Move = [...]uint8{hk, lk, hp, lp}[f/31%4]
		} else if f%31 > 20 {
			in.P[1].Buttons = BtnBlock
		}
		return in, seed
	}
	forfeits := func(f int, in FrameInputs, seed uint64) (FrameInputs, uint64) {
		in, seed = randomInputs(seed, in)
		in.Forfeit = 0
		if f == 400 {
			in.Forfeit = 1
		}
		return in, seed
	}
	// Player 1 walks in and throws; player 2 sometimes throws back in time to tech.
	throws := func(f int, _ FrameInputs, seed uint64) (FrameInputs, uint64) {
		var in FrameInputs
		in.P[0].Buttons = BtnRight
		if f%60 < 2 {
			in.P[0].Move = throw
		}
		if f%180 >= 6 && f%180 < 8 {
			in.P[1].Move = throw
		}
		return in, seed
	}
	return []scenario{
		{"idle_timeout", [2]uint8{ossa, brug}, 1, 8000, func(_ int, in FrameInputs, s uint64) (FrameInputs, uint64) { return in, s }},
		{"brawl_ossa_brug", [2]uint8{ossa, brug}, 2, 6000, brawl},
		{"brawl_brug_ossa", [2]uint8{brug, ossa}, 3, 6000, brawl},
		{"random_ossa_brug", [2]uint8{ossa, brug}, 4, 12000, random},
		{"random_mirror", [2]uint8{brug, brug}, 5, 12000, random},
		{"throws", [2]uint8{brug, ossa}, 7, 4000, throws},
		{"forfeit", [2]uint8{ossa, ossa}, 6, 3000, forfeits},
	}
}

// checksums runs a scenario and returns the checksum after every frame.
func (sc *scenario) checksums() []uint64 {
	s, err := NewMatch(sc.seed, sc.chars)
	if err != nil {
		panic(err)
	}
	out := make([]uint64, 0, sc.n)
	var in FrameInputs
	seed := sc.seed
	for f := range sc.n {
		in, seed = sc.input(f, in, seed)
		s = Step(s, in)
		out = append(out, Checksum(s))
	}
	return out
}

func TestDeterminism(t *testing.T) {
	for _, sc := range scenarios() {
		t.Run(sc.name, func(t *testing.T) {
			t.Parallel()
			want := sc.checksums()
			// Concurrent repeats, so that hidden shared state shows up here or under -race.
			var wg sync.WaitGroup
			for range 4 {
				wg.Go(func() {
					if !reflect.DeepEqual(want, sc.checksums()) {
						t.Error("identical inputs gave different checksums")
					}
				})
			}
			wg.Wait()
		})
	}
}

var updateGolden = flag.String("update-golden", "", "regenerate the golden file, citing the DECISIONS.md entry (such as D-042) that explains the behaviour change")

const goldenPath = "testdata/golden.json"

type golden struct {
	Decision string            `json:"decision"`  // DECISIONS.md entry that justifies these values
	Runs     map[string]string `json:"runs"`      // digest over the checksums of all frames
	Every600 map[string]string `json:"every_600"` // checksum after every 600th frame, to locate a change
}

func (g *golden) digest() string {
	h := uint64(0xcbf29ce484222325)
	for _, sc := range scenarios() {
		for _, c := range []byte(sc.name + g.Runs[sc.name] + g.Every600[sc.name]) {
			h = (h ^ uint64(c)) * 0x100000001b3
		}
	}
	return fmt.Sprintf("%016x", h)
}

// Fixed input sequences must keep producing the same checksums. The file is written only with
// -update-golden=D-nnn, and it is accepted only if DECISIONS.md records its digest there.
func TestGolden(t *testing.T) {
	got := golden{Runs: map[string]string{}, Every600: map[string]string{}}
	for _, sc := range scenarios() {
		h := uint64(0xcbf29ce484222325)
		var marks []string
		for f, c := range sc.checksums() {
			h = (h ^ c) * 0x100000001b3
			if (f+1)%600 == 0 {
				marks = append(marks, fmt.Sprintf("%016x", c))
			}
		}
		got.Runs[sc.name] = fmt.Sprintf("%016x", h)
		got.Every600[sc.name] = strings.Join(marks, " ")
	}
	if *updateGolden != "" {
		got.Decision = *updateGolden
		b, err := json.MarshalIndent(got, "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(goldenPath, append(b, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		t.Logf("wrote %s; DECISIONS.md entry %s must contain: Golden digest: %s", goldenPath, got.Decision, got.digest())
	}
	b, err := os.ReadFile(goldenPath)
	if err != nil {
		t.Fatal(err)
	}
	var want golden
	if err := json.Unmarshal(b, &want); err != nil {
		t.Fatal(err)
	}
	for _, sc := range scenarios() {
		if got.Runs[sc.name] != want.Runs[sc.name] {
			t.Errorf("%s: behaviour changed\n got %s\nwant %s", sc.name, got.Every600[sc.name], want.Every600[sc.name])
		}
	}
	doc, err := os.ReadFile("../../DECISIONS.md")
	if err != nil {
		t.Fatal(err)
	}
	_, entry, ok := strings.Cut(string(doc), "## "+want.Decision+":")
	entry, _, _ = strings.Cut(entry, "\n## ")
	if !ok || !strings.Contains(entry, "Golden digest: "+want.digest()) {
		t.Errorf("DECISIONS.md entry %q does not record \"Golden digest: %s\"", want.Decision, want.digest())
	}
}

func TestScenariosExerciseTheGame(t *testing.T) {
	seen := map[uint8]bool{}
	ends := 0
	for _, sc := range scenarios() {
		s, _ := NewMatch(sc.seed, sc.chars)
		var in FrameInputs
		seed := sc.seed
		for f := range sc.n {
			in, seed = sc.input(f, in, seed)
			s = Step(s, in)
			seen[s.P[0].Action], seen[s.P[1].Action] = true, true
		}
		if s.Phase == PhaseMatchEnd {
			ends++
		}
	}
	for a := ActIdle; a <= ActThrowTech; a++ {
		if !seen[a] {
			t.Errorf("no golden scenario reaches action %d", a)
		}
	}
	if ends == 0 {
		t.Error("no golden scenario finishes a match")
	}
}

func TestNoNetworkingDependency(t *testing.T) {
	out, err := exec.Command("go", "list", "-deps", ".").CombinedOutput()
	if err != nil {
		t.Fatalf("go list: %v\n%s", err, out)
	}
	deps := strings.Fields(string(out))
	if len(deps) < 3 {
		t.Fatalf("suspicious dependency list: %q", deps)
	}
	for _, d := range deps {
		if d == "net" || strings.HasPrefix(d, "net/") || strings.Contains(d, "websocket") ||
			strings.HasPrefix(d, "streetchampion/") && d != "streetchampion/internal/sim" && d != "streetchampion/internal/gamedata" {
			t.Errorf("sim depends on %s", d)
		}
	}
}

// The purity rules, checked on the source: no clocks, I/O, goroutines, channels, floats or maps.
func TestSourceIsPure(t *testing.T) {
	allowed := map[string]bool{`"errors"`: true, `"encoding/binary"`: true, `"streetchampion/internal/gamedata"`: true}
	names, err := filepath.Glob("*.go")
	if err != nil || len(names) == 0 {
		t.Fatalf("no source files: %v", err)
	}
	for _, name := range names {
		if !strings.HasSuffix(name, "_test.go") {
			file, err := parser.ParseFile(token.NewFileSet(), name, nil, 0)
			if err != nil {
				t.Fatal(err)
			}
			ast.Inspect(file, func(n ast.Node) bool {
				switch n := n.(type) {
				case *ast.ImportSpec:
					if !allowed[n.Path.Value] {
						t.Errorf("%s imports %s", name, n.Path.Value)
					}
				case *ast.GoStmt, *ast.MapType, *ast.ChanType, *ast.SelectStmt:
					t.Errorf("%s contains a %T", name, n)
				case *ast.Ident:
					if n.Name == "float32" || n.Name == "float64" {
						t.Errorf("%s uses %s", name, n.Name)
					}
				case *ast.BasicLit:
					if n.Kind == token.FLOAT {
						t.Errorf("%s contains the float literal %s", name, n.Value)
					}
				}
				return true
			})
		}
	}
}
