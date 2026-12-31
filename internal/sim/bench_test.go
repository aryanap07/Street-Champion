package sim

import "testing"

var (
	sinkState State
	sinkSum   uint64
)

// BenchmarkStep measures one tick's simulation work: Step plus Checksum.
func BenchmarkStep(b *testing.B) {
	sc := scenarios()[3]
	start, err := NewMatch(sc.seed, sc.chars)
	if err != nil {
		b.Fatal(err)
	}
	inputs := make([]FrameInputs, 0, 4096)
	var in FrameInputs
	seed := sc.seed
	for range cap(inputs) {
		in, seed = randomInputs(seed, in)
		inputs = append(inputs, in)
	}
	b.ReportAllocs()
	s, i := start, 0
	for b.Loop() {
		s = Step(s, inputs[i%len(inputs)])
		sinkSum = Checksum(s)
		if i++; s.Phase == PhaseMatchEnd {
			s = start
		}
	}
	sinkState = s
}

func TestStepDoesNotAllocate(t *testing.T) {
	for _, s := range []State{fight(t, ossa, brug, 40), melee(t, ossa, brug, ossa, brug)} {
		stepDoesNotAllocate(t, s)
	}
}

func stepDoesNotAllocate(t *testing.T, s State) {
	in := both(Input{BtnRight, hp}, Input{BtnLeft, lk})
	if n := testing.AllocsPerRun(1000, func() {
		s = Step(s, in)
		sinkSum = Checksum(s)
	}); n != 0 {
		t.Errorf("%v allocations per step", n)
	}
}
