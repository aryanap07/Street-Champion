// Follows internal/client/clock.go, with one addition for busy pages (see pong): it estimates which frame the server will be on when a
// message sent now arrives. Times are milliseconds.

class WindowMin {
  constructor() { this.since = null; this.cur = 0; this.prev = 0; }
  add(now, v, span) {
    if (this.since === null) { this.cur = v; this.prev = v; this.since = now; }
    else if (now - this.since > span) { this.prev = this.cur; this.cur = v; this.since = now; }
    this.cur = Math.min(this.cur, v);
  }
  get value() { return Math.min(this.cur, this.prev); }
}

export class Clock {
  constructor(tick) {
    this.tick = tick;
    this.origin = null;
    this.base = new WindowMin();
    this.rtt = new WindowMin();
    this.cap = new WindowMin();
    this.jitter = 0;
  }
  snapshot(now, frame) {
    if (this.origin === null) this.origin = now;
    const v = now - this.origin - frame * this.tick;
    this.base.add(now, v, 2000);
    this.jitter += (v - this.base.value - this.jitter) / 16;
  }
  // pong takes in a reply to a ping sent at sent, which reached the server on the given frame. A page
  // that is busy drawing reads replies late, so its round trip looks longer than it is. The frame does
  // not suffer from that: a message sent at that moment arrived before the next one began.
  pong(now, sent, frame) {
    if (this.origin === null) this.origin = now;
    this.rtt.add(now, now - sent, 10000);
    this.cap.add(now, frame + 1 - (sent - this.origin) / this.tick, 2000);
  }
  get ready() { return this.base.since !== null && this.rtt.since !== null; }
  // position is the server's current frame, with its fraction, when a message sent now arrives.
  position(now) {
    const t = now - this.origin;
    return Math.min((t - this.base.value + this.rtt.value) / this.tick + 1, t / this.tick + this.cap.value);
  }
  arrivalFrame(now) { return Math.floor(this.position(now)); }
  // lead is how many frames beyond the arrival frame an input is aimed.
  lead(inputDelay) { return inputDelay + Math.min(3, Math.floor((2 * this.jitter) / this.tick)); }
  target(now, inputDelay) { return this.arrivalFrame(now) + this.lead(inputDelay); }
}
