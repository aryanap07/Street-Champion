// Package room runs one match. A room is a single goroutine that owns all match state;
// connections reach it only through its inbox channel.
package room

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"runtime/debug"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"streetchampion/internal/metrics"
	"streetchampion/internal/proto"
	"streetchampion/internal/sim"
)

// Fixed properties of the netcode, in frames.
const (
	extraWindow   = 4   // inputs are accepted up to the input delay plus this many frames ahead
	predictLimit  = 6   // missing inputs are repeated this often before turning neutral
	checksumRing  = 120 // checksums kept for comparison with client reports
	fullEvery     = 120 // interval between full states
	inputRing     = 16  // must exceed MaxInputDelay + extraWindow
	inboxSize     = 512 // a burst from every player at once, as after a network stall
	MaxInputDelay = 10
)

// CloseReason tells a client's connection why the room lets go of it.
type CloseReason uint8

const (
	CloseMatchOver CloseReason = iota
	CloseShutdown
	CloseReplaced   // the same player attached from another connection
	ClosePrediction // too many predicted frames
	CloseInternal
)

// Client is the room's view of a connection. The methods never block.
type Client interface {
	// Send queues a message and consumes one reference in every case. False means that the
	// client could not keep up, or is gone, and is being disconnected.
	Send(*proto.Buf) bool
	// Close sends what is already queued and then disconnects.
	Close(CloseReason)
}

// Config holds the timing rules. Tests shorten them.
type Config struct {
	TickInterval   time.Duration
	InputDelay     int
	DesyncCooldown time.Duration // between full states sent to one player because of desyncs
	ReconnectGrace time.Duration // absence after which a player forfeits the round
	EmptyTTL       time.Duration // from the last player leaving to the end of the room
	FinishedLinger time.Duration // from the end of the match to disconnecting its players
}

// DefaultConfig returns the values from the specification.
func DefaultConfig() Config {
	return Config{
		TickInterval:   time.Second / 60,
		InputDelay:     3,
		DesyncCooldown: 5 * time.Second,
		ReconnectGrace: 10 * time.Second,
		EmptyTTL:       30 * time.Second,
		FinishedLinger: 10 * time.Second,
	}
}

// Player describes one seat of a new room.
type Player struct {
	ID     string
	Char   uint8
	Client Client
	Name   string // shown to all players; may be empty
}

// Stats are cumulative counts for one room, for tests and diagnostics.
type Stats struct {
	Frames    uint64                 // simulated
	Desyncs   uint64                 // mismatching reports
	Verified  [sim.MaxPlayers]uint64 // frames whose reported checksum matched, per player
	Predicted [sim.MaxPlayers]uint64 // frames without an input, per player
	Skipped   uint64                 // ticks that never ran
}

type eventKind uint8

const (
	evInput eventKind = iota
	evReport
	evAttach
	evDetach
	evQuit
)

type event struct {
	kind  eventKind
	slot  uint8
	count uint8
	input sim.Input
	frame uint32
	from  Client
	sums  *checksums // evReport only; goes back to the pool
}

type checksums [proto.MaxReport]uint64

var checksumPool = sync.Pool{New: func() any { return new(checksums) }}

type queuedInput struct {
	frame uint32
	valid bool
	in    sim.Input
}

type seat struct {
	id       string
	name     string
	client   Client // nil while disconnected
	quit     bool   // left for good, so nobody has to wait
	inputs   [inputRing]queuedInput
	last     sim.Input
	missing  int       // consecutive frames without an input
	absent   time.Time // start of the current absence, or of the round if later
	forfeit  uint8     // last round forfeited
	resynced time.Time
	desyncAt time.Time // last logged desync
	reported [checksumRing]uint32
	window   predictionWindow
}

// Room is one match.
type Room struct {
	id      string
	rawID   [8]byte
	cfg     Config
	log     *slog.Logger
	metrics *metrics.Metrics

	inbox   chan event
	done    chan struct{}
	current atomic.Uint32 // copy of state.Frame for other goroutines
	over    atomic.Bool   // the match has ended; the room may linger

	// Owned by the Run goroutine.
	state      sim.State
	seed       uint64
	seats      []seat
	snap       proto.Snapshot
	sums       [checksumRing]uint64
	lastSum    uint64
	started    time.Time
	lastTick   time.Time
	lastFired  time.Time
	overrunLog time.Time
	overruns   int           // since overrunLog
	worstGap   time.Duration // since overrunLog
	emptySince time.Time
	finished   bool
	finishedAt time.Time
	endReason  uint8

	stats struct {
		frames, desyncs, skipped atomic.Uint64
		verified, predicted      [sim.MaxPlayers]atomic.Uint64
	}
}

// New prepares a room. Nothing happens until Run.
func New(id [8]byte, seed uint64, players []Player, cfg Config, log *slog.Logger, m *metrics.Metrics) (*Room, error) {
	if cfg.InputDelay < 0 || cfg.InputDelay > MaxInputDelay || cfg.TickInterval <= 0 {
		return nil, errors.New("room: invalid config")
	}
	chars := make([]uint8, len(players))
	for i, p := range players {
		chars[i] = p.Char
	}
	state, err := sim.NewMatch(seed, chars)
	if err != nil {
		return nil, err
	}
	name := hex.EncodeToString(id[:])
	r := &Room{
		id: name, rawID: id, cfg: cfg, metrics: m, state: state, seed: seed,
		log:   log.With("room_id", name),
		inbox: make(chan event, inboxSize),
		done:  make(chan struct{}),
		seats: make([]seat, len(players)),
	}
	r.snap.Players = uint8(len(players))
	for i := range players {
		r.seats[i].id, r.seats[i].name, r.seats[i].client = players[i].ID, players[i].Name, players[i].Client
	}
	return r, nil
}

// ID returns the room's ID.
func (r *Room) ID() string { return r.id }

// Current returns the next frame the room will simulate.
func (r *Room) Current() uint32 { return r.current.Load() }

// Over reports whether the match has ended.
func (r *Room) Over() bool { return r.over.Load() }

// Done is closed when the room is gone.
func (r *Room) Done() <-chan struct{} { return r.done }

// Stats returns the counts so far. It is safe to call from any goroutine.
func (r *Room) Stats() Stats {
	s := Stats{Frames: r.stats.frames.Load(), Desyncs: r.stats.desyncs.Load(), Skipped: r.stats.skipped.Load()}
	for i := range s.Verified {
		s.Verified[i], s.Predicted[i] = r.stats.verified[i].Load(), r.stats.predicted[i].Load()
	}
	return s
}

// PostInput hands an input to the room. It never blocks; false means the inbox was full.
func (r *Room) PostInput(slot int, from Client, frame uint32, in sim.Input) bool {
	return r.tryPost(event{kind: evInput, slot: uint8(slot), from: from, frame: frame, input: in})
}

// PostReport hands checksums of consecutive frames to the room, without blocking.
func (r *Room) PostReport(slot int, from Client, first uint32, sums []uint64) bool {
	ev := event{kind: evReport, slot: uint8(slot), from: from, frame: first, sums: checksumPool.Get().(*checksums)}
	ev.count = uint8(copy(ev.sums[:], sums))
	if !r.tryPost(ev) {
		checksumPool.Put(ev.sums)
		return false
	}
	return true
}

func (r *Room) tryPost(ev event) bool {
	select {
	case r.inbox <- ev:
		return true
	default:
		return false
	}
}

// ErrGone reports that a room has ended.
var ErrGone = errors.New("room: match is over")

// Attach gives a slot to a new connection, replacing any previous one.
func (r *Room) Attach(ctx context.Context, slot int, c Client) error {
	return r.post(ctx, event{kind: evAttach, slot: uint8(slot), from: c})
}

// Detach tells the room that a connection is gone. Its player may come back.
func (r *Room) Detach(ctx context.Context, slot int, c Client) error {
	return r.post(ctx, event{kind: evDetach, slot: uint8(slot), from: c})
}

// Quit tells the room that a player has left on purpose, which costs them the match without a wait.
func (r *Room) Quit(ctx context.Context, slot int, c Client) error {
	return r.post(ctx, event{kind: evQuit, slot: uint8(slot), from: c})
}

func (r *Room) post(ctx context.Context, ev event) error {
	select {
	case <-r.done:
		return ErrGone
	default:
	}
	select {
	case r.inbox <- ev:
		return nil
	case <-r.done:
		return ErrGone
	case <-ctx.Done():
		return ctx.Err()
	}
}

// Run plays the match. It returns when the room has been empty long enough or ctx ends,
// which ends the match with a shutdown message. A panic ends only this room.
func (r *Room) Run(ctx context.Context) {
	defer close(r.done)
	r.metrics.ActiveRooms.Add(1)
	defer func() {
		if v := recover(); v != nil {
			r.metrics.Panics.Add(1)
			r.log.Error("panic in room", "panic", fmt.Sprint(v), "frame", r.state.Frame, "stack", string(debug.Stack()))
			r.abort()
		}
	}()
	r.start()
	ticker := time.NewTicker(r.cfg.TickInterval)
	defer ticker.Stop()
	// While the match runs, each tick empties the inbox. Being woken by every message as well would
	// change nothing, as inputs count from the next tick on, and cost more than the tick itself.
	var inbox <-chan event
	for {
		select {
		case <-ctx.Done():
			r.finish(proto.EndShutdown)
			r.closeAll(CloseShutdown)
			return
		case ev := <-inbox:
			r.handle(&ev)
		case fired := <-ticker.C:
			if r.finished {
				r.broadcastSnapshot()
			} else if r.tick(fired); r.finished {
				ticker.Reset(250 * time.Millisecond) // only housekeeping from now on
				inbox = r.inbox
			}
			if r.expired(time.Now()) {
				if !r.finished { // both players left for good before a result
					r.finished = true
					r.over.Store(true)
					r.metrics.ActiveRooms.Add(-1)
					r.log.Info("match abandoned", "frame", r.state.Frame)
				}
				r.log.Info("room destroyed", "frame", r.state.Frame)
				return
			}
		}
	}
}

// abort is the last step after a panic. Clients may be what panicked, so guard again.
func (r *Room) abort() {
	defer func() {
		if v := recover(); v != nil {
			r.log.Error("panic while aborting room", "panic", fmt.Sprint(v))
		}
	}()
	if !r.finished {
		r.finished = true
		r.over.Store(true)
		r.metrics.ActiveRooms.Add(-1)
	}
	r.closeAll(CloseInternal)
}

func (r *Room) start() {
	r.started = time.Now()
	r.overrunLog = r.started.Add(-9 * time.Second) // the first summary may come early
	ids := make([]string, len(r.seats))
	for slot := range r.seats {
		ids[slot] = r.seats[slot].id
	}
	r.log.Info("match started", "players", ids)
	for slot := range r.seats {
		if r.seats[slot].client != nil {
			r.sendMatchStart(slot, false)
		}
	}
	for slot := range r.seats {
		if r.seats[slot].client == nil {
			r.vacate(slot)
		}
	}
}

// tick simulates exactly one frame. If ticks were missed they stay missed.
func (r *Room) tick(fired time.Time) {
	now := time.Now()
	r.checkOverrun(now, fired)
	for n := len(r.inbox); n > 0; n-- {
		ev := <-r.inbox
		r.handle(&ev)
	}

	frame := r.state.Frame
	applied := proto.Applied{}
	for slot := range r.seats {
		applied.In.P[slot], applied.Source[slot] = r.takeInput(slot, frame)
	}
	applied.In.Forfeit = r.forfeits(now)

	round := r.state.Round
	r.state = sim.Step(r.state, applied.In)
	sum := sim.Checksum(r.state)
	r.lastSum = sum
	r.sums[frame%checksumRing] = sum
	r.current.Store(r.state.Frame)
	r.stats.frames.Add(1)
	if r.state.Round != round && len(r.seats) == 2 {
		// Absent players get a new grace period with each round. Not in a brawl: there the others
		// play on, and need not wait again for someone who may be gone for good.
		for slot := range r.seats {
			r.seats[slot].absent = now
		}
	}

	copy(r.snap.History[1:], r.snap.History[:proto.History-1])
	r.snap.History[0] = applied
	r.snap.Frame, r.snap.Checksum = frame, sum
	r.snap.Count = uint8(min(proto.History, frame+1))
	r.broadcastSnapshot()
	if r.state.Frame%fullEvery == 0 {
		buf := proto.GetBuf()
		buf.B = proto.AppendFullState(buf.B, proto.FullPeriodic, sum, &r.state)
		r.broadcast(buf)
	}
	r.metrics.TickDuration.Observe(time.Since(fired))

	r.checkPrediction(applied.Source)
	if r.state.Phase == sim.PhaseMatchEnd {
		r.finish(proto.EndFinished)
	}
}

// broadcastSnapshot sends the latest snapshot. Each one repeats the inputs of the seven frames
// before it, which covers for lost predecessors. The last one of a match has no successor to
// cover for it, so it is repeated until the players leave.
func (r *Room) broadcastSnapshot() {
	buf := proto.GetBuf()
	buf.B = proto.AppendSnapshot(buf.B, &r.snap)
	r.broadcast(buf)
}

// checkOverrun counts late ticks and ticks that were skipped altogether.
func (r *Room) checkOverrun(now, fired time.Time) {
	interval := r.cfg.TickInterval
	if !r.lastTick.IsZero() {
		if gap := now.Sub(r.lastTick); gap > interval+time.Millisecond {
			r.overruns++
			r.worstGap = max(r.worstGap, gap)
			r.metrics.Overruns.Add(1)
		}
		// Skipped ticks are logged at most once a second. Ticks that were merely late happen
		// all the time at this precision, so they are summed up every ten seconds.
		logEvery := 10 * time.Second
		if skipped := (fired.Sub(r.lastFired)+interval/2)/interval - 1; skipped > 0 {
			logEvery = time.Second
			r.metrics.SkippedTicks.Add(uint64(skipped))
			r.stats.skipped.Add(uint64(skipped))
		}
		if r.overruns > 0 && now.Sub(r.overrunLog) >= logEvery {
			r.log.Warn("tick overrun", "frame", r.state.Frame, "worst_interval", r.worstGap,
				"overruns", r.overruns, "skipped_total", r.stats.skipped.Load())
			r.overrunLog, r.overruns, r.worstGap = now, 0, 0
		}
	}
	r.lastTick, r.lastFired = now, fired
}

// takeInput returns the input to use for a player on a frame, and where it came from.
func (r *Room) takeInput(slot int, frame uint32) (sim.Input, uint8) {
	s := &r.seats[slot]
	if q := &s.inputs[frame%inputRing]; q.valid && q.frame == frame {
		q.valid = false
		s.last, s.missing = q.in, 0
		return q.in, proto.SourceReal
	}
	s.missing++
	if s.missing <= predictLimit {
		return s.last, proto.SourcePredicted
	}
	s.last = sim.Input{}
	return sim.Input{}, proto.SourceNeutral
}

// forfeits returns the players whose absence costs them the current round.
func (r *Room) forfeits(now time.Time) (mask uint8) {
	if r.state.Phase != sim.PhaseIntro && r.state.Phase != sim.PhaseFight {
		return 0
	}
	for slot := range r.seats {
		s := &r.seats[slot]
		if s.client != nil || s.forfeit == r.state.Round || !s.quit && now.Sub(s.absent) < r.cfg.ReconnectGrace {
			continue
		}
		s.forfeit = r.state.Round
		mask |= 1 << slot
		r.metrics.Forfeits.Add(1)
		r.log.Info("round forfeited", "player_id", s.id, "round", r.state.Round, "frame", r.state.Frame)
	}
	return mask
}

func (r *Room) checkPrediction(source [sim.MaxPlayers]uint8) {
	for slot := range r.seats {
		s := &r.seats[slot]
		if s.client == nil {
			continue // absence has its own rule
		}
		r.metrics.PlayerFrames.Add(1)
		predicted := source[slot] != proto.SourceReal
		if predicted {
			r.metrics.PredictedFrames.Add(1)
			r.stats.predicted[slot].Add(1)
		}
		switch s.window.add(predicted) {
		case verdictWarn:
			r.log.Warn("many predicted frames", "player_id", s.id, "frame", r.state.Frame,
				"predicted", s.window.short, "of", shortWindow)
		case verdictKick:
			r.log.Warn("disconnecting: too many predicted frames", "player_id", s.id, "frame", r.state.Frame,
				"predicted", s.window.long, "of", longWindow)
			r.metrics.AbuseKicks.Add(1)
			s.client.Close(ClosePrediction)
			r.vacate(slot)
		}
	}
}

func (r *Room) handle(ev *event) {
	s := &r.seats[ev.slot]
	switch ev.kind {
	case evAttach:
		r.attach(int(ev.slot), ev.from)
	case evDetach:
		if s.client == ev.from {
			r.vacate(int(ev.slot))
		}
	case evQuit:
		if s.client == ev.from {
			s.quit = true
			r.vacate(int(ev.slot))
		}
	case evInput:
		if s.client == ev.from && !r.finished {
			r.queueInput(s, ev.frame, ev.input)
		}
	case evReport:
		if s.client == ev.from {
			r.compare(int(ev.slot), ev)
		}
		checksumPool.Put(ev.sums)
	}
}

// queueInput accepts inputs for [current+1, current+delay+4]. The first input for a frame wins.
func (r *Room) queueInput(s *seat, frame uint32, in sim.Input) {
	ahead := int64(frame) - int64(r.state.Frame)
	q := &s.inputs[frame%inputRing]
	switch {
	case ahead < 1:
		r.metrics.RejectedInputs[metrics.RejectLate].Add(1)
	case ahead > int64(r.cfg.InputDelay+extraWindow):
		r.metrics.RejectedInputs[metrics.RejectEarly].Add(1)
	case q.valid && q.frame == frame:
		r.metrics.RejectedInputs[metrics.RejectDuplicate].Add(1)
	default:
		*q = queuedInput{frame: frame, valid: true, in: in}
	}
}

// compare checks reported checksums against the last 120 frames.
func (r *Room) compare(slot int, ev *event) {
	s := &r.seats[slot]
	bad, badFrame := 0, uint32(0)
	for i, sum := range ev.sums[:ev.count] {
		f := int64(ev.frame) + int64(i)
		if age := int64(r.state.Frame) - f; age < 1 || age > checksumRing {
			continue // not simulated yet, or no longer known
		}
		idx := f % checksumRing
		if s.reported[idx] == uint32(f)+1 {
			continue // reports may overlap; the first one counts
		}
		s.reported[idx] = uint32(f) + 1
		if r.sums[idx] == sum {
			r.metrics.Verified.Add(1)
			r.stats.verified[slot].Add(1)
			continue
		}
		if bad++; bad == 1 {
			badFrame = uint32(f)
		}
	}
	if bad == 0 {
		return
	}
	r.metrics.Desyncs.Add(uint64(bad))
	r.stats.desyncs.Add(uint64(bad))
	now := time.Now()
	if now.Sub(s.desyncAt) >= time.Second {
		s.desyncAt = now
		r.log.Warn("desync", "player_id", s.id, "frame", badFrame, "mismatches", bad)
	}
	if now.Sub(s.resynced) >= r.cfg.DesyncCooldown {
		s.resynced = now
		r.metrics.Resyncs.Add(1)
		r.sendFullState(slot, proto.FullResync)
	}
}

func (r *Room) attach(slot int, c Client) {
	s := &r.seats[slot]
	if s.client != nil && s.client != c {
		s.client.Close(CloseReplaced)
	}
	s.client, s.quit = c, false
	s.window = predictionWindow{}
	r.emptySince = time.Time{}
	r.log.Info("player attached", "player_id", s.id, "frame", r.state.Frame)
	r.sendMatchStart(slot, true)
	if r.finished {
		buf := proto.GetBuf()
		buf.B = proto.AppendMatchEnd(buf.B, r.endReason, r.state.MatchResult, r.state.Frame, r.lastSum)
		r.send(slot, buf)
		return
	}
	r.notify(proto.NoticePeerReturned, slot)
	if len(r.seats) > 2 {
		for o := range r.seats { // the newcomer has missed who is away
			if r.seats[o].client == nil {
				r.send(slot, notice(proto.NoticePeerLeft, o))
			}
		}
	}
}

// vacate marks a slot as disconnected and starts its grace period.
func (r *Room) vacate(slot int) {
	s := &r.seats[slot]
	s.client = nil
	now := time.Now()
	s.absent = now
	r.log.Info("player left", "player_id", s.id, "frame", r.state.Frame)
	for o := range r.seats {
		if r.seats[o].client != nil {
			if !r.finished {
				r.notify(proto.NoticePeerLeft, slot)
			}
			return
		}
	}
	r.emptySince = now
}

func (r *Room) finish(reason uint8) {
	if r.finished {
		return
	}
	r.finished, r.finishedAt, r.endReason = true, time.Now(), reason
	r.over.Store(true)
	r.metrics.ActiveRooms.Add(-1)
	r.log.Info("match ended", "reason", endName(reason), "result", r.state.MatchResult, "frame", r.state.Frame,
		"duration", r.finishedAt.Sub(r.started).Round(time.Millisecond))
	buf := proto.GetBuf()
	buf.B = proto.AppendMatchEnd(buf.B, reason, r.state.MatchResult, r.state.Frame, r.lastSum)
	r.broadcast(buf)
}

func endName(reason uint8) string {
	if reason == proto.EndShutdown {
		return "server shutdown"
	}
	return "finished"
}

// expired releases the players of a finished match and reports whether the room can go: at once if
// everybody has left on purpose, so that it makes room for the next match.
func (r *Room) expired(now time.Time) bool {
	if r.finished && now.Sub(r.finishedAt) >= r.cfg.FinishedLinger {
		r.closeAll(CloseMatchOver)
	}
	if r.emptySince.IsZero() {
		return false
	}
	return now.Sub(r.emptySince) >= r.cfg.EmptyTTL || !slices.ContainsFunc(r.seats, func(s seat) bool { return !s.quit })
}

func (r *Room) closeAll(reason CloseReason) {
	for slot := range r.seats {
		if c := r.seats[slot].client; c != nil {
			c.Close(reason)
			r.vacate(slot)
		}
	}
}

func (r *Room) sendMatchStart(slot int, resumed bool) {
	given := make([]string, len(r.seats))
	var chars [sim.MaxPlayers]uint8
	for i := range r.seats {
		given[i], chars[i] = r.seats[i].name, r.state.P[i].Char
	}
	names := proto.GetBuf()
	names.B = proto.AppendNames(names.B, given)
	r.send(slot, names)
	buf := proto.GetBuf()
	buf.B = proto.AppendMatchStart(buf.B, &proto.MatchStart{
		Resumed: resumed, Slot: uint8(slot), Chars: chars, Players: uint8(len(r.seats)),
		Seed: r.seed, Frame: r.state.Frame, TickNanos: uint32(r.cfg.TickInterval),
		InputDelay: uint8(r.cfg.InputDelay), RoomID: r.rawID,
	})
	r.send(slot, buf)
	r.sendFullState(slot, proto.FullAttach)
}

func (r *Room) sendFullState(slot int, reason uint8) {
	buf := proto.GetBuf()
	buf.B = proto.AppendFullState(buf.B, reason, sim.Checksum(r.state), &r.state)
	r.send(slot, buf)
}

func notice(code uint8, about int) *proto.Buf {
	buf := proto.GetBuf()
	buf.B = proto.AppendNotice(buf.B, code, uint8(about))
	return buf
}

// notify tells everybody else what happened to a player.
func (r *Room) notify(code uint8, about int) {
	for slot := range r.seats {
		if slot != about {
			r.send(slot, notice(code, about))
		}
	}
}

// send passes the caller's reference to one player, if connected.
func (r *Room) send(slot int, buf *proto.Buf) {
	c := r.seats[slot].client
	if c == nil {
		buf.Release()
		return
	}
	if !c.Send(buf) {
		r.vacate(slot)
	}
}

// broadcast shares one encoded message with every connected player and gives up the
// caller's reference.
func (r *Room) broadcast(buf *proto.Buf) {
	for slot := range r.seats {
		if r.seats[slot].client != nil {
			buf.Retain()
			r.send(slot, buf)
		}
	}
	buf.Release()
}
