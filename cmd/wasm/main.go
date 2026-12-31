//go:build js && wasm

// Command wasm exposes the unmodified simulation to the browser client, so that the page
// and the server run the same code. It holds a few states in numbered slots; JavaScript
// passes integers only, and exchanges whole states through one buffer in the canonical
// encoding of internal/sim.
package main

import (
	"unsafe"

	"streetchampion/internal/gamedata"
	"streetchampion/internal/sim"
)

const slotCount = 8

var (
	slots [slotCount]sim.State
	io    [sim.MaxEncodedSize]byte
)

func slot(i int32) *sim.State { return &slots[uint32(i)%slotCount] }

//go:wasmexport scIO
func scIO() unsafe.Pointer { return unsafe.Pointer(&io) }

//go:wasmexport scIOSize
func scIOSize() int32 { return sim.MaxEncodedSize }

//go:wasmexport scDataHash
func scDataHash() int64 { return int64(gamedata.Data.Hash) }

// scNew starts a match of n players in a slot; chars holds a character per byte, the first in the
// lowest. It returns 0 if there is no such match.
//
//go:wasmexport scNew
func scNew(dst int32, seed int64, n, chars int32) int32 {
	if n < 0 || n > sim.MaxPlayers {
		return 0
	}
	var c [sim.MaxPlayers]uint8
	for i := range c {
		c[i] = uint8(chars >> (8 * i))
	}
	s, err := sim.NewMatch(uint64(seed), c[:n])
	if err != nil {
		return 0
	}
	*slot(dst) = s
	return 1
}

// scStep simulates one frame: dst becomes the state after src. Each player's input has two bytes,
// buttons and move; a and b hold those of players 1 and 2, and 3 and 4.
//
//go:wasmexport scStep
func scStep(dst, src, a, b, forfeit int32) {
	in := sim.FrameInputs{Forfeit: uint8(forfeit)}
	for i, v := range [sim.MaxPlayers]int32{a, a >> 16, b, b >> 16} {
		in.P[i] = sim.Input{Buttons: uint8(v), Move: uint8(v >> 8)}
	}
	*slot(dst) = sim.Step(*slot(src), in)
}

//go:wasmexport scCopy
func scCopy(dst, src int32) { *slot(dst) = *slot(src) }

//go:wasmexport scChecksum
func scChecksum(src int32) int64 { return int64(sim.Checksum(*slot(src))) }

// scSave writes a state to the exchange buffer and returns its length.
//
//go:wasmexport scSave
func scSave(src int32) int32 { return int32(len(sim.AppendState(io[:0], slot(src)))) }

// scLoad reads a state of n bytes from the exchange buffer. It returns 0 if the state is invalid.
//
//go:wasmexport scLoad
func scLoad(dst, n int32) int32 {
	if uint32(n) > uint32(len(io)) {
		return 0
	}
	s, err := sim.DecodeState(io[:n])
	if err != nil {
		return 0
	}
	*slot(dst) = s
	return 1
}

func main() { select {} }
