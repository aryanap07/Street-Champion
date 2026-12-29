package metrics

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestExposition(t *testing.T) {
	var m Metrics
	m.TickDuration.Observe(500 * time.Nanosecond)
	m.TickDuration.Observe(time.Second)
	m.PlayerFrames.Store(200)
	m.PredictedFrames.Store(50)
	m.Dropped[DropRateLimit].Add(3)
	w := httptest.NewRecorder()
	m.ServeHTTP(w, nil)
	out := w.Body.String()
	for _, want := range []string{
		`duel_tick_duration_seconds_bucket{le="1e-06"} 1`,
		`duel_tick_duration_seconds_bucket{le="+Inf"} 2`,
		"duel_tick_duration_seconds_count 2",
		"duel_active_rooms 0", "duel_connected_players 0", "duel_desyncs_total 0",
		`duel_dropped_messages_total{reason="rate_limit"} 3`,
		"duel_predicted_frame_ratio 0.25",
	} {
		if !strings.Contains(out, want+"\n") {
			t.Errorf("missing %q in:\n%s", want, out)
		}
	}
	if n := testing.AllocsPerRun(100, func() { m.TickDuration.Observe(time.Millisecond) }); n != 0 {
		t.Errorf("Observe allocates %v times", n)
	}
}
