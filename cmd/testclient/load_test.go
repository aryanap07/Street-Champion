package main

import (
	"math"
	"testing"
)

func TestQuantile(t *testing.T) {
	after := map[string]float64{
		`d_bucket{le="1"}`: 60, `d_bucket{le="2"}`: 110, `d_bucket{le="4"}`: 110, `d_bucket{le="+Inf"}`: 110, "d_count": 110,
	}
	before := map[string]float64{`d_bucket{le="1"}`: 10, `d_bucket{le="2"}`: 10, `d_bucket{le="4"}`: 10, `d_bucket{le="+Inf"}`: 10, "d_count": 10}
	for q, want := range map[float64]float64{0.25: 0.5, 0.5: 1, 0.75: 1.5, 1: 2} {
		if got := quantile(before, after, "d", q); math.Abs(got-want) > 1e-9 {
			t.Errorf("quantile %v = %v, want %v", q, got, want)
		}
	}
}
