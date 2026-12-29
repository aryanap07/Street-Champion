package sim

// nextRandom is SplitMix64: it returns the advanced RNG state and a random value. The state
// is passed and returned explicitly and lives in State.RNG.
func nextRandom(state uint64) (next, value uint64) {
	next = state + 0x9e3779b97f4a7c15
	z := next
	z = (z ^ z>>30) * 0xbf58476d1ce4e5b9
	z = (z ^ z>>27) * 0x94d049bb133111eb
	return next, z ^ z>>31
}
