// The first practice match starts with the controls, one at a time, while the computer waits.
import { W } from './gfx.js';
import { ACT, MOVE } from './sim.js';
import { ACTION_NAMES } from './input.js';
import { C, panel, say } from './ui.js';

const attack = (m) => (p) => p.move === m && (p.action === ACT.MOVE || p.action === ACT.THROW_HOLD);
const LESSONS = [ // action, what it is for, and whether the fighter does it
  ['right', 'WALK TO YOUR RIVAL', (p) => p.action === ACT.WALK],
  ['lp', 'QUICK, AND HARD TO PUNISH', attack(MOVE.LP)],
  ['hk', 'SLOWER, BUT IT HURTS', attack(MOVE.HK)],
  ['up', 'OVER A LOW KICK', (p) => p.y > 0],
  ['block', 'HOLD IT WHEN THEY ATTACK', (p) => p.action === ACT.BLOCK],
  ['throw', 'UP CLOSE, IT BEATS A BLOCK', attack(MOVE.THROW)],
];
const PATIENCE = 60 * 7; // a lesson that is not taken up is dropped

export class Coach {
  constructor() { this.n = 0; this.t = 0; this.good = 0; this.learnt = 0; }
  get busy() { return this.n < LESSONS.length; }
  get asks() { return this.busy && !this.good ? LESSONS[this.n][0] : null; }
  // update watches the player's fighter; it returns true once, when the lessons are over.
  update(p) {
    this.t++;
    if (!this.busy) return false;
    if (this.good) { if (--this.good) return false; }
    else if (LESSONS[this.n][2](p)) { this.good = 34; this.learnt++; return false; }
    else if (this.t < PATIENCE) return false;
    this.n++; this.t = 0;
    return !this.busy;
  }
  draw(v, names) {
    if (!this.busy) { if (this.t < 110) say(v, 'NOW KNOCK OUT YOUR RIVAL!', W / 2, 48, this.t & 8 ? C.YELLOW : C.WHITE); return; }
    const [action, why] = LESSONS[this.n], key = names[action], w = Math.max(20, key.length * 8 + 8);
    panel(v, 76, 40, 232, 34);
    const name = action === 'right' ? 'WALK' : ACTION_NAMES[action], left = W / 2 - (name.length * 8 + 10 + w) / 2;
    say(v, name, left, 47, C.YELLOW, 0);
    v.rect(left + name.length * 8 + 9, 44, w + 2, 13, C.INK); v.rect(left + name.length * 8 + 10, 45, w, 11, this.good ? C.GREEN : this.t & 16 ? C.WHITE : C.STEEL);
    say(v, key, left + name.length * 8 + 10 + w / 2, 47, this.good || this.t & 16 ? C.INK : C.WHITE);
    say(v, this.good ? 'GOOD!' : why, W / 2, 61, this.good ? C.GREEN : C.CREAM);
  }
}
