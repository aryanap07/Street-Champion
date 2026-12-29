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
	io    [sim.EncodedSize]byte
)

func slot(i int32) *sim.State { return &slots[uint32(i)%slotCount] }

//go:wasmexport scIO
func scIO() unsafe.Pointer { return unsafe.Pointer(&io) }

//go:wasmexport scIOSize
func scIOSize() int32 { return sim.EncodedSize }

//go:wasmexport scDataHash
func scDataHash() int64 { return int64(gamedata.Data.Hash) }

// scNew starts a match in a slot. It returns 0 if a character is unknown.
//
//go:wasmexport scNew
func scNew(dst int32, seed int64, c0, c1 int32) int32 {
	if uint32(c0) > 255 || uint32(c1) > 255 {
		return 0
	}
	s, err := sim.NewMatch(uint64(seed), [2]uint8{uint8(c0), uint8(c1)})
	if err != nil {
		return 0
	}
	*slot(dst) = s
	return 1
}

// scStep simulates one frame: dst becomes the state after src.
//
//go:wasmexport scStep
func scStep(dst, src, b0, m0, b1, m1, forfeit int32) {
	*slot(dst) = sim.Step(*slot(src), sim.FrameInputs{
		P:       [2]sim.Input{{Buttons: uint8(b0), Move: uint8(m0)}, {Buttons: uint8(b1), Move: uint8(m1)}},
		Forfeit: uint8(forfeit),
	})
}

//go:wasmexport scCopy
func scCopy(dst, src int32) { *slot(dst) = *slot(src) }

//go:wasmexport scChecksum
func scChecksum(src int32) int64 { return int64(sim.Checksum(*slot(src))) }

// scSave writes a state to the exchange buffer.
//
//go:wasmexport scSave
func scSave(src int32) { sim.AppendState(io[:0], slot(src)) }

// scLoad reads a state from the exchange buffer. It returns 0 if the state is invalid.
//
//go:wasmexport scLoad
func scLoad(dst int32) int32 {
	s, err := sim.DecodeState(io[:])
	if err != nil {
		return 0
	}
	*slot(dst) = s
	return 1
}

func main() { select {} }
