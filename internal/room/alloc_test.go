//go:build !race

package room

import "testing"

// Under the race detector sync.Pool drops items on purpose, so this runs without it.
func TestTickDoesNotAllocate(t *testing.T) {
	_, tick := benchRoom(t)
	tick() // fill the pool
	if n := testing.AllocsPerRun(5000, tick); n != 0 {
		t.Errorf("%v allocations per tick", n)
	}
}
