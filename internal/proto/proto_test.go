package proto

import (
	"errors"
	"reflect"
	"strings"
	"testing"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/sim"
)

func testState(t testing.TB) sim.State {
	s, err := sim.NewMatch(99, [2]uint8{0, 1})
	if err != nil {
		t.Fatal(err)
	}
	for range 200 {
		s = sim.Step(s, sim.FrameInputs{P: [2]sim.Input{{Buttons: sim.BtnRight}, {Buttons: sim.BtnLeft}}})
	}
	return s
}

func testSnapshot() Snapshot {
	s := Snapshot{Frame: 0x01020304, Checksum: 0x1122334455667788, Count: History}
	for i := range s.History {
		s.History[i] = Applied{
			In: sim.FrameInputs{
				P:       [2]sim.Input{{Buttons: uint8(i), Move: uint8(i % 6)}, {Buttons: 0x1f, Move: 5}},
				Forfeit: uint8(i % 4),
			},
			Source: [2]uint8{uint8(i % 3), uint8((i + 1) % 3)},
		}
	}
	return s
}

func TestClientMessagesRoundTrip(t *testing.T) {
	var m ClientMessage
	if err := DecodeClient(AppendInput(nil, 70000, sim.Input{Buttons: 9, Move: 4}), &m); err != nil ||
		m.Type != TypeInput || m.Frame != 70000 || m.Input != (sim.Input{Buttons: 9, Move: 4}) {
		t.Errorf("input: %+v, %v", m, err)
	}
	sums := make([]uint64, MaxReport)
	for i := range sums {
		sums[i] = uint64(i) << 40
	}
	if err := DecodeClient(AppendChecksumReport(nil, 7, sums), &m); err != nil ||
		m.Frame != 7 || int(m.Count) != len(sums) || !reflect.DeepEqual(m.Sums[:], sums) {
		t.Errorf("report: %+v, %v", m, err)
	}
	if err := DecodeClient(AppendPing(nil, 3, 1<<50), &m); err != nil || m.Seq != 3 || m.Time != 1<<50 {
		t.Errorf("ping: %+v, %v", m, err)
	}
}

func TestServerMessagesRoundTrip(t *testing.T) {
	var m ServerMessage
	snap := testSnapshot()
	b := AppendSnapshot(nil, &snap)
	if len(b) != SnapshotSize {
		t.Errorf("snapshot is %d bytes, want %d", len(b), SnapshotSize)
	}
	if err := DecodeServer(b, &m); err != nil || m.Snapshot != snap {
		t.Errorf("snapshot: %+v, %v", m.Snapshot, err)
	}
	st := testState(t)
	b = AppendFullState(nil, FullResync, sim.Checksum(st), &st)
	if len(b) != FullStateSize {
		t.Errorf("full state is %d bytes, want %d", len(b), FullStateSize)
	}
	if err := DecodeServer(b, &m); err != nil || m.State != st || m.Reason != FullResync {
		t.Errorf("full state: %v", err)
	}
	b[20] ^= 1
	if err := DecodeServer(b, &m); err == nil {
		t.Error("full state with a wrong checksum accepted")
	}
	start := MatchStart{true, 1, [2]uint8{1, 0}, 1 << 60, 500, 16666666, 3, [8]byte{1, 2, 3, 4, 5, 6, 7, 8}}
	if err := DecodeServer(AppendMatchStart(nil, &start), &m); err != nil || m.MatchStart != start {
		t.Errorf("match start: %+v, %v", m.MatchStart, err)
	}
	if err := DecodeServer(AppendPong(nil, 1, 2, 3), &m); err != nil || m.Seq != 1 || m.Time != 2 || m.Frame != 3 {
		t.Errorf("pong: %v", err)
	}
	if err := DecodeServer(AppendError(nil, CodeMalformed, strings.Repeat("x", 999)), &m); err != nil || m.Code != CodeMalformed || len(m.Text) != MaxErrorText {
		t.Errorf("error: %v", err)
	}
	if err := DecodeServer(AppendMatchEnd(nil, EndShutdown, sim.ResultDraw, 9, 8), &m); err != nil || m.Reason != EndShutdown || m.Result != sim.ResultDraw || m.Frame != 9 || m.Checksum != 8 {
		t.Errorf("match end: %v", err)
	}
	if err := DecodeServer(AppendNotice(nil, NoticePeerReturned, 1), &m); err != nil || m.Code != uint16(NoticePeerReturned) || m.Slot != 1 {
		t.Errorf("notice: %v", err)
	}
}

func TestDecodeClientRejects(t *testing.T) {
	input := AppendInput(nil, 1, sim.Input{})
	with := func(b []byte, i int, v byte) []byte {
		b = append([]byte(nil), b...)
		b[i] = v
		return b
	}
	tests := []struct {
		name string
		in   []byte
		want error
	}{
		{"empty", nil, ErrMalformed},
		{"version only", []byte{Version}, ErrMalformed},
		{"version 0", with(input, 0, 0), ErrVersion},
		{"future version", with(input, 0, Version+1), ErrVersion},
		{"future version, one byte", []byte{Version + 1}, ErrVersion},
		{"unknown type", with(input, 1, 0x7f), ErrUnknownType},
		{"server message from a client", AppendPong(nil, 1, 2, 3), ErrUnknownType},
		{"truncated input", input[:len(input)-1], ErrMalformed},
		{"trailing byte", append(append([]byte(nil), input...), 0), ErrMalformed},
		{"unknown move", with(input, 7, gamedata.MoveCount), ErrUnknownMove},
		{"unknown button", with(input, 6, 0x20), ErrUnknownMove},
		{"empty report", []byte{Version, TypeChecksumReport, 0, 0, 0, 0, 0}, ErrMalformed},
		{"report count too large", append([]byte{Version, TypeChecksumReport, 0, 0, 0, 0, MaxReport + 1}, make([]byte, 8*(MaxReport+1))...), ErrMalformed},
		{"report shorter than its count", []byte{Version, TypeChecksumReport, 0, 0, 0, 0, 2, 1, 2, 3}, ErrMalformed},
		{"short ping", []byte{Version, TypePing, 1}, ErrMalformed},
		{"oversized", make([]byte, MaxMessageSize+1), ErrMalformed},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var m ClientMessage
			if err := DecodeClient(tt.in, &m); !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

func TestDecodeHello(t *testing.T) {
	tests := []struct{ name, in, code string }{
		{"character", `{"type":"hello","protocol_version":1,"character":"ossa_vane"}`, ""},
		{"token", `{"type":"hello","protocol_version":1,"token":"abc"}`, ""},
		{"future version with unknown fields", `{"type":"hello","protocol_version":2,"region":"x"}`, "bad_version"},
		{"no version", `{"type":"hello","character":"ossa_vane"}`, "malformed"},
		{"both", `{"type":"hello","protocol_version":1,"character":"a","token":"b"}`, "malformed"},
		{"neither", `{"type":"hello","protocol_version":1}`, "malformed"},
		{"unknown field", `{"type":"hello","protocol_version":1,"character":"a","health":9999}`, "malformed"},
		{"trailing data", `{"type":"hello","protocol_version":1,"character":"a"}{}`, "malformed"},
		{"wrong type", `{"type":"hi","protocol_version":1,"character":"a"}`, "malformed"},
		{"not JSON", "\x01\x02", "malformed"},
		{"too large", `{"type":"` + strings.Repeat("x", MaxMessageSize) + `"}`, "malformed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := DecodeHello([]byte(tt.in))
			if got := ""; err != nil {
				got = err.Code
				if got != tt.code {
					t.Errorf("code %q, want %q", got, tt.code)
				}
			} else if tt.code != "" {
				t.Errorf("accepted, want %q", tt.code)
			}
		})
	}
}

func TestBufReferenceCount(t *testing.T) {
	b := GetBuf()
	b.Retain()
	b.Release()
	b.Release()
	defer func() {
		if recover() == nil {
			t.Error("an extra Release went unnoticed")
		}
	}()
	b.Release()
}

// Any bytes must decode without panicking, and what decodes must re-encode identically.
func FuzzDecodeClient(f *testing.F) {
	f.Add(AppendInput(nil, 5, sim.Input{Buttons: 3, Move: 2}))
	f.Add(AppendChecksumReport(nil, 5, []uint64{1, 2, 3}))
	f.Add(AppendPing(nil, 5, 6))
	f.Add([]byte{2, 1})
	f.Fuzz(func(t *testing.T, b []byte) {
		var m ClientMessage
		if DecodeClient(b, &m) != nil {
			return
		}
		var out []byte
		switch m.Type {
		case TypeInput:
			out = AppendInput(nil, m.Frame, m.Input)
		case TypeChecksumReport:
			out = AppendChecksumReport(nil, m.Frame, m.Sums[:m.Count])
		case TypePing:
			out = AppendPing(nil, m.Seq, m.Time)
		}
		if string(out) != string(b) {
			t.Errorf("re-encoded %x as %x", b, out)
		}
	})
}

func FuzzDecodeServer(f *testing.F) {
	snap, st := testSnapshot(), testState(f)
	f.Add(AppendSnapshot(nil, &snap))
	f.Add(AppendFullState(nil, FullAttach, sim.Checksum(st), &st))
	f.Add(AppendMatchStart(nil, &MatchStart{Slot: 1}))
	f.Add(AppendPong(nil, 1, 2, 3))
	f.Add(AppendError(nil, 1, "text"))
	f.Add(AppendMatchEnd(nil, 0, 1, 2, 3))
	f.Add(AppendNotice(nil, 1, 1))
	f.Fuzz(func(t *testing.T, b []byte) {
		var m ServerMessage
		if DecodeServer(b, &m) != nil {
			return
		}
		var out []byte
		switch m.Type {
		case TypeSnapshot:
			out = AppendSnapshot(nil, &m.Snapshot)
		case TypeFullState:
			out = AppendFullState(nil, m.Reason, m.Checksum, &m.State)
		case TypeMatchStart:
			out = AppendMatchStart(nil, &m.MatchStart)
		case TypePong:
			out = AppendPong(nil, m.Seq, m.Time, m.Frame)
		case TypeError:
			out = AppendError(nil, m.Code, m.Text)
		case TypeMatchEnd:
			out = AppendMatchEnd(nil, m.Reason, m.Result, m.Frame, m.Checksum)
		case TypeNotice:
			out = AppendNotice(nil, uint8(m.Code), m.Slot)
		}
		if string(out) != string(b) {
			t.Errorf("re-encoded %x as %x", b, out)
		}
	})
}

func FuzzDecodeHello(f *testing.F) {
	f.Add([]byte(`{"type":"hello","protocol_version":1,"character":"ossa_vane"}`))
	f.Fuzz(func(t *testing.T, b []byte) { DecodeHello(b) })
}

var sink int

// BenchmarkEncodeSnapshot covers the per-tick encoding, including the pooled buffer.
func BenchmarkEncodeSnapshot(b *testing.B) {
	snap := testSnapshot()
	b.ReportAllocs()
	b.SetBytes(SnapshotSize)
	for b.Loop() {
		buf := GetBuf()
		buf.B = AppendSnapshot(buf.B, &snap)
		sink += len(buf.B)
		buf.Release()
	}
}

func BenchmarkEncodeFullState(b *testing.B) {
	st := testState(b)
	sum := sim.Checksum(st)
	b.ReportAllocs()
	for b.Loop() {
		buf := GetBuf()
		buf.B = AppendFullState(buf.B, FullPeriodic, sum, &st)
		sink += len(buf.B)
		buf.Release()
	}
}

func BenchmarkDecodeInput(b *testing.B) {
	msg := AppendInput(nil, 5, sim.Input{Buttons: 3, Move: 2})
	var m ClientMessage
	b.ReportAllocs()
	for b.Loop() {
		if err := DecodeClient(msg, &m); err != nil {
			b.Fatal(err)
		}
	}
}
