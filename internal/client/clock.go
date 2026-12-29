package client

import (
	"math"
	"time"
)

// clock estimates which frame the server will be on when a message sent now arrives.
//
// Every snapshot gives one sample of "arrival time minus frame x tick". The smallest recent
// sample belongs to the snapshot with the least delay; together with the smallest recent RTT
// it places the server's timeline on the local clock without synchronised clocks.
type clock struct {
	tick   time.Duration
	origin time.Time
	base   windowMin
	rtt    windowMin
	jitter time.Duration // smoothed excess delay of snapshots
}

// windowMin is the minimum over roughly the last one to two spans.
type windowMin struct {
	cur, prev time.Duration
	since     time.Time
}

func (w *windowMin) add(now time.Time, v, span time.Duration) {
	if w.since.IsZero() {
		w.cur, w.prev, w.since = v, v, now
	} else if now.Sub(w.since) > span {
		w.prev, w.cur, w.since = w.cur, v, now
	}
	w.cur = min(w.cur, v)
}

func (w *windowMin) value() time.Duration { return min(w.cur, w.prev) }

func (c *clock) snapshot(now time.Time, frame uint32) {
	if c.origin.IsZero() {
		c.origin = now
	}
	v := now.Sub(c.origin) - time.Duration(frame)*c.tick
	c.base.add(now, v, 2*time.Second)
	c.jitter += (v - c.base.value() - c.jitter) / 16
}

func (c *clock) pong(now time.Time, rtt time.Duration) { c.rtt.add(now, rtt, 10*time.Second) }

func (c *clock) ready() bool { return !c.base.since.IsZero() && !c.rtt.since.IsZero() }

// arrivalFrame is the server's current frame at the moment a message sent now arrives, on a
// trip without jitter.
func (c *clock) arrivalFrame(now time.Time) int64 {
	since := now.Sub(c.origin) - c.base.value() + c.rtt.value()
	return int64(math.Floor(float64(since)/float64(c.tick))) + 1
}

// target is the frame to aim an input at: the input delay ahead of the server, plus up to
// three frames when the connection jitters. The server accepts at most delay+4.
func (c *clock) target(now time.Time, inputDelay int) int64 {
	extra := min(3, int64(2*c.jitter/c.tick))
	return c.arrivalFrame(now) + int64(inputDelay) + extra
}
