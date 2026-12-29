// Package metrics keeps the server's counters and writes them in the Prometheus text
// format. Updates are atomic and never allocate, so the tick path can use them.
package metrics

import (
	"fmt"
	"io"
	"math"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"
)

// Drop reasons: why a message was discarded.
const (
	DropQueueFull = iota // outgoing: the client's send queue was full
	DropRateLimit        // incoming: over the rate limit
	DropRoomBusy         // incoming: the room's inbox was full
	DropInvalid          // incoming: failed to decode
	DropNoRoom           // incoming: sent outside a match
	dropReasons
)

// Input rejection reasons.
const (
	RejectLate = iota
	RejectEarly
	RejectDuplicate
	rejectReasons
)

var (
	dropNames   = [dropReasons]string{"queue_full", "rate_limit", "room_busy", "invalid", "no_room"}
	rejectNames = [rejectReasons]string{"late", "early", "duplicate"}
)

// histBuckets upper bounds grow by a factor of sqrt(2) from 1 µs to about 46 ms.
const histBuckets = 32

var histBounds = func() (b [histBuckets]time.Duration) {
	for i := range b {
		b[i] = time.Duration(1000 * math.Pow(2, float64(i)/2))
	}
	return b
}()

// Histogram counts durations in fixed exponential buckets.
type Histogram struct {
	buckets [histBuckets + 1]atomic.Uint64
	sum     atomic.Int64
}

// Observe records one duration.
func (h *Histogram) Observe(d time.Duration) {
	i := 0
	for i < histBuckets && d > histBounds[i] {
		i++
	}
	h.buckets[i].Add(1)
	h.sum.Add(int64(d))
}

// Metrics is the full set. The zero value is ready to use.
type Metrics struct {
	TickDuration     Histogram // ticker fire to the end of enqueue
	Overruns         atomic.Uint64
	SkippedTicks     atomic.Uint64
	ActiveRooms      atomic.Int64 // rooms with a running match
	Rooms            atomic.Int64 // all rooms, finished ones included
	ConnectedPlayers atomic.Int64
	QueuedPlayers    atomic.Int64
	Matches          atomic.Uint64
	Desyncs          atomic.Uint64
	Resyncs          atomic.Uint64
	Verified         atomic.Uint64 // frames whose client checksum matched
	PlayerFrames     atomic.Uint64 // frames simulated for connected players, one per player
	PredictedFrames  atomic.Uint64 // the part of PlayerFrames that had no input
	AbuseKicks       atomic.Uint64
	Forfeits         atomic.Uint64
	Panics           atomic.Uint64
	Dropped          [dropReasons]atomic.Uint64
	RejectedInputs   [rejectReasons]atomic.Uint64
	RejectedConns    atomic.Uint64
}

// ServeHTTP writes the Prometheus text exposition.
func (m *Metrics) ServeHTTP(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	m.write(w)
}

func (m *Metrics) write(w io.Writer) {
	head := func(name, kind, help string) { fmt.Fprintf(w, "# HELP %s %s\n# TYPE %s %s\n", name, help, name, kind) }
	counter := func(name, help string, v uint64) { head(name, "counter", help); fmt.Fprintf(w, "%s %d\n", name, v) }
	gauge := func(name, help string, v int64) { head(name, "gauge", help); fmt.Fprintf(w, "%s %d\n", name, v) }

	const tick = "duel_tick_duration_seconds"
	head(tick, "histogram", "Time from ticker fire to the end of enqueue.")
	total := uint64(0)
	for i := range m.TickDuration.buckets {
		total += m.TickDuration.buckets[i].Load()
		le := "+Inf"
		if i < histBuckets {
			le = strconv.FormatFloat(histBounds[i].Seconds(), 'g', -1, 64)
		}
		fmt.Fprintf(w, "%s_bucket{le=%q} %d\n", tick, le, total)
	}
	fmt.Fprintf(w, "%s_sum %g\n%s_count %d\n", tick, time.Duration(m.TickDuration.sum.Load()).Seconds(), tick, total)

	counter("duel_tick_overruns_total", "Ticks that started more than 1 ms after the target interval.", m.Overruns.Load())
	counter("duel_ticks_skipped_total", "Ticks that never ran because the room was behind.", m.SkippedTicks.Load())
	gauge("duel_active_rooms", "Rooms with a running match.", m.ActiveRooms.Load())
	gauge("duel_rooms", "All rooms, including finished ones that are not yet destroyed.", m.Rooms.Load())
	gauge("duel_connected_players", "Clients that completed the handshake and are connected.", m.ConnectedPlayers.Load())
	gauge("duel_queued_players", "Players waiting for an opponent.", m.QueuedPlayers.Load())
	counter("duel_matches_total", "Matches started.", m.Matches.Load())
	counter("duel_desyncs_total", "Client checksums that did not match.", m.Desyncs.Load())
	counter("duel_resyncs_total", "Full states sent to recover from a desync.", m.Resyncs.Load())
	counter("duel_checksums_verified_total", "Client checksums that matched.", m.Verified.Load())
	frames, predicted := m.PlayerFrames.Load(), m.PredictedFrames.Load()
	counter("duel_player_frames_total", "Frames simulated for connected players, one per player.", frames)
	counter("duel_predicted_frames_total", "Player frames without an input, repeated or neutral.", predicted)
	head("duel_predicted_frame_ratio", "gauge", "Predicted player frames divided by all player frames since start.")
	fmt.Fprintf(w, "duel_predicted_frame_ratio %g\n", float64(predicted)/float64(max(frames, 1)))
	counter("duel_prediction_kicks_total", "Clients disconnected for too many predicted frames.", m.AbuseKicks.Load())
	counter("duel_forfeits_total", "Rounds forfeited by absent players.", m.Forfeits.Load())
	counter("duel_panics_total", "Recovered panics.", m.Panics.Load())
	counter("duel_rejected_connections_total", "Connections refused before or during the handshake.", m.RejectedConns.Load())
	head("duel_dropped_messages_total", "counter", "Messages discarded, by reason.")
	for i := range m.Dropped {
		fmt.Fprintf(w, "duel_dropped_messages_total{reason=%q} %d\n", dropNames[i], m.Dropped[i].Load())
	}
	head("duel_rejected_inputs_total", "counter", "Inputs outside the accepted window, or repeated.")
	for i := range m.RejectedInputs {
		fmt.Fprintf(w, "duel_rejected_inputs_total{reason=%q} %d\n", rejectNames[i], m.RejectedInputs[i].Load())
	}
}
