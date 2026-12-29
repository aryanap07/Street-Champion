// An offline match on the same simulation, for practice and for the attract mode. It offers the
// parts of Session that the fight screen uses.
import { SLOT, PHASE } from './sim.js';

const TICK = 1000 / 60;

export class LocalMatch {
  constructor({ sim, chars, seed, players, now = () => performance.now() }) {
    Object.assign(this, { sim, chars, seed, players, now });
    if (!sim.create(SLOT.LOCAL, seed, chars)) throw new Error('unknown character');
    this.slot = 0;
    this.status = 'playing';
    this.result = null;
    this.paused = false;
    this.peerLeftAt = null;
    this.last = null;
    this.debt = 0;
    this.confirmed = sim.view(SLOT.LOCAL);
  }
  tick() {
    if (this.confirmed.phase === PHASE.MATCH_END) return;
    const [a, b] = this.players.map((p, i) => p(this.confirmed, i));
    this.sim.step(SLOT.LOCAL, SLOT.LOCAL, { b0: a.buttons, m0: a.move, b1: b.buttons, m1: b.move, forfeit: 0 });
    this.confirmed = this.sim.view(SLOT.LOCAL);
    if (this.confirmed.phase === PHASE.MATCH_END) {
      this.status = 'over';
      this.result = { reason: 0, result: this.confirmed.matchResult, verified: true };
    }
  }
  pump() { /* nothing to send */ }
  view(now = this.now()) {
    if (this.last !== null && !this.paused) {
      this.debt = Math.min(this.debt + (now - this.last) / TICK, 5); // a long pause is not caught up
      // A display near 60 Hz gets exactly one frame each time instead of an occasional 0 or 2.
      while (this.debt > 0.9) { this.tick(); this.debt = Math.max(this.debt - 1, -0.1); }
    }
    this.last = now;
    return this.confirmed;
  }
  leave() { this.status = 'over'; }
}
