// One online match, from joining the queue to the result. Follows internal/client: it simulates
// exactly the inputs that snapshots echo, reports its checksums, and aims inputs with the clock.
//
// On top of that confirmed state it shows a speculative one: the confirmed state is copied and
// stepped a few frames ahead with this player's own pending inputs, repeating the opponent's last
// one, as the server would. Speculation is thrown away every frame and never reported.
import {
  T, END, FULL, CLOSE, NOTICE, SOURCE_REAL, decodeServer, encodeInput, encodeReport, encodePing, encodeBegin,
} from './proto.js';
import { Clock } from './clock.js';
import { SLOT, PHASE } from './sim.js';

const HISTORY = 1024;        // frames of inputs and checksums kept, a power of two
const REPORT_EVERY = 8;      // a report covers this many frames
const GAP_PATIENCE = 30;     // frames to wait for a missing input before adopting a full state
export const MAX_AHEAD = 12; // most frames shown beyond the confirmed state: enough for a ping of 200 ms
const FELT_DELAY = 2;        // frames between a press and the frame shown using it
const RETRY_MS = 1000;
const FIRST_RETRY_MS = 250;
export const GRACE_MS = 10000; // room.DefaultConfig().ReconnectGrace: absence that costs a round
const GIVE_UP_MS = 32000;    // an abandoned room lives for 30 s
const HANDSHAKE_MS = 8000;
const MAX_EXTRA = 3;         // frames of lead beyond the input delay; the server accepts at most 4
const STALL_MS = 4000;       // silence after which the connection counts as dead
const SEARCH_TRIES = 30;     // attempts in a row to take up a search again before giving up

const KEY = 'streetchampion.session';

// interrupted reports whether this tab was in a match when its page was closed.
export function interrupted() { try { return sessionStorage.getItem(KEY) !== null; } catch { return false; } }

// tokenStore keeps the session token for a page reload, in this tab only.
export function tokenStore(storage) {
  return {
    save(url, token) { try { storage.setItem(KEY, JSON.stringify({ url, token })); } catch { /* full or blocked: no reload recovery */ } },
    load(url) {
      try {
        const v = JSON.parse(storage.getItem(KEY));
        if (v && v.url === url && typeof v.token === 'string') return v.token;
      } catch { /* unreadable: treated as absent */ }
      this.clear();
      return null;
    },
    clear() { try { storage.removeItem(KEY); } catch { /* blocked storage holds nothing */ } },
  };
}

export class Session {
  #token = null;
  #ws = null;

  // status: idle, connecting, queued, playing, lost, over, failed
  constructor({ sim, url, store, sample, name = '', room = '', now = () => performance.now(), Socket = globalThis.WebSocket }) {
    Object.assign(this, { sim, url, store, sample, name, room, now, Socket });
    this.status = 'idle';
    this.failure = '';       // code of what went wrong, for the screen to word
    this.stats = { compared: 0, mismatches: 0, resyncs: 0, gaps: 0, predicted: 0, errors: 0, reattached: 0 };
    this.slot = 0;
    this.chars = [0, 0];
    this.names = ['', ''];   // what the players call themselves, by slot
    this.seed = 0n;
    this.result = null;      // {reason, result, verified} once the match is over
    this.away = [];          // by slot, since when a rival has been away
    this.lobby = null;       // who waits in the private room, as T.LOBBY tells it
    this.lostAt = null;
    this.have = false;
    this.playedOnce = false;
    this.searching = false;  // waiting for a rival; a broken line is then mended by joining again
    this.reached = false;    // the server took the connection, but has not answered yet
    this.tries = 0;
  }

  join(character) { this.character = character; this.#connect(); }

  // resume reattaches with the token kept from before a reload. False if there is none.
  resume() {
    this.#token = this.store.load(this.url);
    if (!this.#token) return false;
    this.lostAt = this.now();
    this.#connect();
    return true;
  }

  // leave ends the session for good.
  leave() {
    this.#forget();
    this.status = 'over';
    this.#drop(CLOSE.NORMAL, 'bye');
  }

  // begin asks the server to start the match of the room this player hosts.
  begin() { if (this.status === 'queued') this.#send(encodeBegin()); }
  // peerLeftAt is since when somebody whom the fight waits for has been away. A brawl waits for nobody.
  get peerLeftAt() { return this.chars.length === 2 ? this.away[1 - this.slot] ?? null : null; }

  #forget() { this.#token = null; this.store.clear(); }

  #drop(code, why) {
    const ws = this.#ws;
    this.#ws = null;
    if (ws && ws.readyState <= 1) { try { ws.close(code, why); } catch { /* already closing */ } }
  }

  #connect() {
    this.#drop(CLOSE.NORMAL, 'reconnecting');
    this.status = this.#token && !this.searching ? 'lost' : 'connecting';
    this.attemptAt = this.now();
    this.welcomed = false;
    this.lobby = null;
    this.clock = null;
    this.hist = new Array(HISTORY).fill(null);
    this.mine = new Map();   // own inputs by frame, until confirmed
    this.next = 0;
    this.pings = 0;
    this.pos = null;
    this.pause = 0;          // longest recent gap between two pumps
    this.pumpedAt = null;
    this.end = null;
    this.synced = false;     // a state arrived on this connection
    this.heardAt = this.now();
    let ws;
    try { ws = new this.Socket(this.url); } catch { this.#failed('unreachable'); return; }
    this.#ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      if (ws !== this.#ws) return;
      this.reached = true;
      const hello = { type: 'hello', protocol_version: 1, data_hash: this.sim.dataHash, name: this.name };
      if (this.#token) hello.token = this.#token; else { hello.character = this.character; if (this.room) { hello.room = this.room; hello.lobby = true; } }
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = (e) => { if (ws === this.#ws) this.#message(e.data); };
    ws.onclose = (e) => { if (ws === this.#ws) { this.#ws = null; this.#closed(e.code); } };
    ws.onerror = () => { /* onclose follows and carries the code */ };
  }

  #failed(code) {
    this.failure = code;
    this.#forget();
    this.status = 'failed';
    this.#drop(CLOSE.NORMAL, 'bye');
  }

  #closed(code) {
    if (this.status === 'over' || this.status === 'failed') return;
    if (code === CLOSE.REPLACED) return this.#failed('replaced');
    if (code === CLOSE.GOING_AWAY) return this.#failed('shutting_down');
    // The page was frozen, or the network changed. A server that cannot be reached at all is reported at once.
    if (this.tries < (this.searching ? SEARCH_TRIES : this.reached && this.status === 'connecting' ? 3 : 0)) {
      this.tries++;
      this.status = 'connecting';
      this.attemptAt = Math.max(this.attemptAt, this.now() - RETRY_MS + FIRST_RETRY_MS);
      return;
    }
    if (!this.#token || !(this.playedOnce || this.status === 'lost')) return this.#failed(this.welcomed ? 'dropped' : 'unreachable');
    if (this.status !== 'lost') this.lostAt = this.now();
    this.failure = code === CLOSE.PREDICTION ? 'slow' : 'dropped';
    this.status = 'lost';
    this.attemptAt = Math.max(this.attemptAt, this.now() - RETRY_MS + FIRST_RETRY_MS);
  }

  #message(data) {
    const now = this.now();
    this.heardAt = now;
    try {
      if (typeof data === 'string') this.#handshake(JSON.parse(data), now);
      else if (!this.welcomed) throw new Error('match message before the welcome');
      else this.#handle(decodeServer(data), now);
    } catch {
      // Never print the message: a handshake reply holds the token.
      this.stats.errors++;
      if (!this.welcomed && this.status !== 'lost' && !this.searching) this.#failed('bad_reply'); // else worth another try
      else { this.#drop(CLOSE.NORMAL, 'bad message'); this.#closed(0); }
      return;
    }
    this.pump(now);
  }

  #handshake(m, now) {
    // The token is tried first, because the match may have begun just as the line broke. If it had
    // not, the server knows no such seat and the search starts anew.
    if (m.type === 'error' && m.code === 'bad_token' && this.searching) { this.#token = null; return this.#connect(); }
    if (m.type === 'error') return this.#failed(String(m.code));
    if (m.type !== 'welcome' || !(m.tick_interval_ns > 0)) throw new Error('unexpected reply');
    this.#token = m.token;
    this.welcomed = true;
    this.inputDelay = m.input_delay;
    this.clock = new Clock(m.tick_interval_ns / 1e6);
    this.startedAt = now;
    this.tries = 0;
    if (this.status === 'connecting') { this.status = 'queued'; this.searching = true; }
  }

  #handle(m, now) {
    switch (m.type) {
      case T.MATCH_START:
        this.lobby = null; this.away = [];
        this.slot = m.slot; this.chars = m.chars; this.seed = m.seed; this.inputDelay = m.inputDelay;
        this.store.save(this.url, this.#token);
        if (!m.resumed && !this.synced) {
          if (!this.sim.create(SLOT.CONFIRMED, m.seed, m.chars)) throw new Error('unknown character');
          this.#adopt(0);
        } else if (m.resumed) this.stats.reattached++;
        return;
      case T.SNAPSHOT:
        this.clock.snapshot(now, m.frame);
        this.#store(m);
        return this.#advance();
      case T.FULL_STATE: return this.#fullState(m);
      case T.PONG: return this.clock.pong(now, this.startedAt + m.time / 1000, m.frame);
      case T.NAMES: this.names = m.names; return;
      case T.ERROR: this.stats.errors++; return;
      case T.MATCH_END:
        this.end = m;
        return this.#finishIfDone();
      case T.NOTICE:
        if (m.slot !== this.slot) this.away[m.slot] = m.code === NOTICE.PEER_LEFT ? now : null;
        return;
      case T.LOBBY: this.lobby = m;
    }
  }

  #adopt(frame) {
    this.frame = frame;
    this.first = frame;
    this.have = this.synced = this.playedOnce = true;
    this.searching = false;
    this.lostAt = null;
    this.status = 'playing';
    this.confirmed = this.sim.view(SLOT.CONFIRMED);
  }

  #fullState(m) {
    const frame = new DataView(m.raw.buffer, m.raw.byteOffset).getUint32(8, true);
    if (this.synced && m.reason !== FULL.RESYNC && frame <= this.frame + GAP_PATIENCE) return;
    if (!this.sim.load(SLOT.SCRATCH, m.raw) || this.sim.checksum(SLOT.SCRATCH) !== m.checksum) throw new Error('corrupt state');
    if (m.reason === FULL.RESYNC) this.stats.resyncs++;
    else if (this.synced) this.stats.gaps += frame - this.frame;
    this.sim.copy(SLOT.CONFIRMED, SLOT.SCRATCH);
    this.#adopt(frame);
    this.#advance();
  }

  #at(frame) {
    const i = frame & (HISTORY - 1);
    let r = this.hist[i];
    if (!r || r.frame !== frame) r = this.hist[i] = { frame, input: null, sum: null, local: null };
    return r;
  }

  #store(m) {
    const top = this.#at(m.frame);
    top.sum = m.checksum;
    for (let i = 0; i < m.count; i++) {
      const r = this.#at(m.frame - i);
      if (r.input) continue;
      r.input = m.history[i];
      if (r.input.source[this.slot] !== SOURCE_REAL) this.stats.predicted++;
    }
    if (top.local !== null) this.#compare(top);
  }

  #compare(r) {
    this.stats.compared++;
    if (r.sum !== r.local) this.stats.mismatches++;
    r.sum = null; // count each frame once: the last snapshot of a match is repeated
  }

  // advance simulates every frame whose inputs are known, in order.
  #advance() {
    if (!this.synced) return;
    let moved = false;
    for (let r = this.#at(this.frame); r.input; r = this.#at(this.frame)) {
      this.sim.step(SLOT.CONFIRMED, SLOT.CONFIRMED, r.input);
      r.local = this.sim.checksum(SLOT.CONFIRMED);
      if (r.sum !== null) this.#compare(r);
      this.lastApplied = r.input;
      this.mine.delete(this.frame);
      this.frame++;
      moved = true;
      if (this.frame % REPORT_EVERY === 0) this.#report();
    }
    if (moved) this.confirmed = this.sim.view(SLOT.CONFIRMED);
    this.#finishIfDone();
  }

  #report() {
    const from = Math.max(this.first, this.frame - REPORT_EVERY), sums = [];
    for (let f = from; f < this.frame; f++) {
      const { local } = this.#at(f);
      if (local === null) return;
      sums.push(local);
    }
    if (sums.length) this.#send(encodeReport(from, sums));
  }

  #finishIfDone() {
    const m = this.end;
    if (!m || this.status === 'over') return;
    if (m.reason === END.FINISHED && (!this.synced || this.frame < m.frame)) return;
    this.#report();
    this.result = {
      reason: m.reason, result: m.result,
      verified: m.reason !== END.FINISHED || this.sim.checksum(SLOT.CONFIRMED) === m.checksum,
    };
    this.leave();
  }

  #send(bytes) {
    if (this.#ws && this.#ws.readyState === 1) this.#ws.send(bytes);
  }

  // pump sends what is due. It is called on every message, every drawn frame and by a worker's
  // timer, so a hidden tab keeps its connection and its inputs alive.
  pump(now = this.now()) {
    if (this.status === 'over' || this.status === 'failed' || this.status === 'idle') return;
    if (this.status === 'lost' && now - this.lostAt > GIVE_UP_MS) return this.#failed('gone');
    if (this.#ws && !this.welcomed && now - this.attemptAt > HANDSHAKE_MS) {
      this.reached = false;
      this.#drop(CLOSE.NORMAL, 'timeout');
      return this.#closed(0);
    }
    if (this.#ws && (this.status === 'playing' || this.status === 'queued') && now - this.heardAt > STALL_MS) {
      this.#drop(CLOSE.NORMAL, 'stalled');
      return this.#closed(0);
    }
    if (!this.#ws) {
      if ((this.status === 'lost' || this.status === 'connecting') && now - this.attemptAt > RETRY_MS) this.#connect();
      return;
    }
    if (!this.welcomed) return;

    const elapsed = now - this.startedAt;
    const due = elapsed > 2000 ? 9 + Math.floor((elapsed - 2000) / 500) : Math.floor(elapsed / 250) + 1;
    if (due > this.pings) { this.pings = due; this.#send(encodePing(due, elapsed * 1000)); }

    if (this.status !== 'playing' || !this.clock.ready || this.end) return;
    // This page's own pauses make inputs late just as the network's do. Remember the longest of
    // the last seconds and aim that much further ahead.
    const pause = Math.min(200, now - (this.pumpedAt ?? now));
    this.pumpedAt = now;
    if (pause >= this.pause) { this.pause = pause; this.pausedAt = now; } else if (now - this.pausedAt > 3000) this.pause *= 0.995;
    const aim = this.clock.arrivalFrame(now) + this.#lead();
    this.next = Math.max(this.next, this.clock.arrivalFrame(now) + 1, 1);
    for (; this.next <= aim; this.next++) {
      const input = this.sample();
      this.mine.set(this.next, input);
      this.#send(encodeInput(this.next, input.buttons, input.move));
    }
  }

  #lead() {
    const own = Math.ceil(this.pause / this.clock.tick) - this.inputDelay + 1;
    return this.inputDelay + Math.max(0, Math.min(MAX_EXTRA, Math.max(own, this.clock.lead(0))));
  }

  // view returns the state to draw now.
  view(now = this.now()) {
    if (!this.have) return null;
    let ahead = 0;
    if (this.status === 'playing' && this.clock.ready && !this.end && this.lastApplied) {
      const want = this.clock.position(now) + this.#lead() - FELT_DELAY;
      if (this.pos === null || Math.abs(want - this.pos) > 10) this.pos = want;
      else {
        this.pos += (now - this.viewedAt) / this.clock.tick;
        this.pos += (want - this.pos) * 0.05;
      }
      this.viewedAt = now;
      ahead = Math.min(MAX_AHEAD, Math.floor(this.pos) - this.frame);
    }
    this.ahead = Math.max(0, ahead);
    if (ahead <= 0) return this.confirmed;
    const { sim, slot, lastApplied: last } = this;
    const b = `b${slot}`, k = `m${slot}`;
    let own = { buttons: last[b], move: last[k] };
    const brawl = this.chars.length > 2, held = []; // fighters of a brawl who seem to be knocked out
    let shown = this.confirmed;
    sim.copy(SLOT.SHOWN, SLOT.CONFIRMED);
    for (let f = this.frame; f < this.frame + ahead; f++) {
      own = this.mine.get(f) ?? own;
      const e = { ...last, [b]: own.buttons, [k]: own.move, forfeit: 0 };
      // The end of a round is never guessed: a knockout must not be taken back. In a brawl the others
      // fight on, and only the one whose knockout is not certain yet stands still.
      sim.copy(SLOT.SCRATCH, SLOT.SHOWN);
      sim.step(SLOT.SCRATCH, SLOT.SCRATCH, e);
      if (sim.phase(SLOT.SHOWN) === PHASE.FIGHT && sim.phase(SLOT.SCRATCH) !== PHASE.FIGHT) break;
      sim.copy(SLOT.SHOWN, SLOT.SCRATCH);
      if (!brawl) continue;
      const next = sim.view(SLOT.SHOWN);
      next.p.forEach((p, i) => { if (p.health <= 0 && this.confirmed.p[i].health > 0) held[i] ??= shown.p[i]; });
      shown = next;
    }
    if (!brawl) return sim.view(SLOT.SHOWN);
    return { ...shown, p: shown.p.map((p, i) => held[i] ?? p) };
  }

  get rtt() { return this.clock && this.clock.ready ? Math.max(0, this.clock.rtt.value) : null; }
}
