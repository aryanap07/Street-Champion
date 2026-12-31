package sim

import (
	"reflect"
	"testing"
	"unsafe"
)

// If this fails, State changed. Update AppendState, DecodeState, EncodedSize and these two
// numbers, and, if a duel is encoded differently, bump the protocol version and regenerate the golden files.
const (
	wantStateSize = 184
	wantFields    = 8 + 1 + MaxPlayers*(17+3)
)

func TestStateSizeGuard(t *testing.T) {
	if got := unsafe.Sizeof(State{}); got != wantStateSize {
		t.Fatalf("unsafe.Sizeof(State{}) = %d, want %d", got, wantStateSize)
	}
}

// leaves calls f for every integer in v and fails on any kind State must not contain.
func leaves(t *testing.T, path string, v reflect.Value, f func(string, reflect.Value)) {
	switch v.Kind() {
	case reflect.Struct:
		for i := range v.NumField() {
			leaves(t, path+"."+v.Type().Field(i).Name, v.Field(i), f)
		}
	case reflect.Array:
		for i := range v.Len() {
			leaves(t, path+"["+string(rune('0'+i))+"]", v.Index(i), f)
		}
	case reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64,
		reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		f(path, v)
	default:
		t.Errorf("%s has kind %s; State may hold only fixed-size integers and arrays", path, v.Kind())
	}
}

func TestChecksumCoversEveryField(t *testing.T) {
	base, err := NewMatch(42, []uint8{0, 1, 1, 0})
	if err != nil {
		t.Fatal(err)
	}
	want := Checksum(base)
	seen := map[uint64]string{want: "unmodified"}
	n := 0
	s := base
	leaves(t, "State", reflect.ValueOf(&s).Elem(), func(path string, v reflect.Value) {
		n++
		if path == "State.N" {
			return // it shows in the length
		}
		// Flip the lowest and the highest bit in turn, so truncation is caught too.
		for _, bit := range []int{0, v.Type().Bits() - 1} {
			old := reflect.ValueOf(v.Interface())
			if v.CanInt() {
				v.SetInt(int64(uint64(v.Int())^1<<bit) << (64 - v.Type().Bits()) >> (64 - v.Type().Bits()))
			} else {
				v.SetUint(v.Uint() ^ 1<<bit)
			}
			sum := Checksum(s)
			if prev, dup := seen[sum]; dup {
				t.Errorf("%s bit %d: same checksum as %s", path, bit, prev)
			}
			seen[sum] = path
			v.Set(old)
		}
	})
	if n != wantFields {
		t.Errorf("State has %d integer fields, want %d", n, wantFields)
	}
	if Checksum(s) != want {
		t.Error("test did not restore the state")
	}
}

func TestChecksumIsFNV1aOfCanonicalEncoding(t *testing.T) {
	s, _ := NewMatch(0x0102030405060708, []uint8{0, 1})
	enc := AppendState(nil, &s)
	if len(enc) != EncodedSize(2) {
		t.Fatalf("encoded %d bytes, want %d", len(enc), EncodedSize(2))
	}
	if enc[0] != 8 || enc[7] != 1 {
		t.Errorf("RNG is not little-endian: % x", enc[:8])
	}
	h := uint64(14695981039346656037)
	for _, b := range enc {
		h ^= uint64(b)
		h *= 1099511628211
	}
	if got := Checksum(s); got != h {
		t.Errorf("Checksum = %x, want %x", got, h)
	}
}

func TestStateRoundTrip(t *testing.T) {
	for n := 2; n <= MaxPlayers; n++ {
		s, _ := NewMatch(9, []uint8{1, 0, 1, 0}[:n])
		var in FrameInputs
		seed := uint64(3)
		for range 5000 {
			in, seed = brawlInputs(seed, in)
			s = Step(s, in)
			b := AppendState(nil, &s)
			got, err := DecodeState(b)
			if err != nil || got != s || len(b) != EncodedSize(n) {
				t.Fatalf("round trip of %d players: %v\n%+v\n%+v", n, err, got, s)
			}
		}
	}
}

func FuzzDecodeState(f *testing.F) {
	s, _ := NewMatch(9, []uint8{1, 0})
	f.Add(AppendState(nil, &s))
	s.Phase, s.P[0].Action, s.P[0].Move = PhaseFight, ActMove, 2
	f.Add(AppendState(nil, &s))
	for n := 3; n <= MaxPlayers; n++ {
		s, _ := NewMatch(9, []uint8{1, 0, 0, 1}[:n])
		s.Phase = PhaseFight
		f.Add(AppendState(nil, &s))
	}
	f.Fuzz(func(t *testing.T, b []byte) {
		s, err := DecodeState(b)
		if err != nil {
			return
		}
		for i := range 64 { // whatever decodes must also simulate without panicking
			s = Step(s, FrameInputs{P: [MaxPlayers]Input{{Buttons: uint8(i), Move: uint8(i % 7)}, {Move: uint8(i % 5)}}})
		}
	})
}
