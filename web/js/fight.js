// The fight as seen and heard. It reads states from a match (online or local) and never changes
// them; everything here - sparks, shake, held poses, the fall after a knockout - is presentation.
import { W } from './gfx.js';
import { STAGE_BASE } from './art/paint.js';
import { GROUND, STAGES, stage } from './art/stages.js';
import { poseFor, sprite } from './anim.js';
import { ACT, MOVE, MOVE_IDS, PHASE, SUB } from './sim.js';
import { Effects } from './fx.js';
import { C, GOLD, HOT, P1, P2, STEELY, big, loadFighters, panel, say, namesOf } from './ui.js';
import { GRACE_MS } from './session.js';

const HEAVY = new Set([MOVE.HP, MOVE.HK]);
const BAR = 140, BAR_Y = 15;
const MARGIN = 20; // how far the camera sees past the arena's walls, so a cornered fighter is whole
const CHIPS = [[6, 7, 1], [12, 13, 1]]; // water for Ossa, wax for Brug

// shares writes two shares of health as percentages, with as many decimals as it takes to tell
// different ones apart.
export function shares(two) {
  for (let n = 0; ; n++) {
    const out = two.map((x) => `${(Math.floor(x * 100 * 10 ** n + 1e-9) / 10 ** n).toFixed(n)}%`);
    if (n === 3 || two[0] === two[1] || out[0] !== out[1]) return out;
  }
}

export class FightView {
  // data is {characters: [json, json], rules}. mode is 'online', 'practice' or 'demo';
  // cards are the two portraits of the versus card.
  constructor({ match, data, audio, options, mode, cards }) {
    Object.assign(this, { match, data, audio, options, mode, cards });
    this.moves = match.chars.map((c) => Object.fromEntries(data.characters[c].moves.map((m) => [MOVE_IDS.indexOf(m.id), m])));
    this.stage = stage(Number(match.seed % BigInt(STAGES)));
    this.song = ['quay', 'tallow'][Number(match.seed % BigInt(STAGES))];
    this.fx = new Effects();
    this.t = 0;
    this.cam = null;
    this.prev = null;
    this.mem = [this.#freshMemory(), this.#freshMemory()];
    this.trail = [1, 1]; this.trailWait = [0, 0];
    this.combo = [{ n: 0, show: 0 }, { n: 0, show: 0 }];
    this.seen = new Map();
    this.names = namesOf(data.characters, match.chars);
    this.shake = 0; this.flash = 0;
    this.banner = null;
    this.boxes = false;
    this.koAt = null;
    this.curtain = mode === 'online' ? 0 : 99; // online matches start at once, so the versus card is short
  }
  #freshMemory() { return { action: -1, age: 0, hurt: 'high', thrown: false, held: null, hold: 0, last: 'stance', white: 0, jolt: 0 }; }

  loadPalette(v) {
    this.stage.colors.forEach((c, i) => { v.pal[STAGE_BASE + i] = c; });
    v.setBank(10, this.stage.crowdPalette);
    loadFighters(v, this.match.chars);
  }

  // once lets an event through unless the same one was shown a few frames ago. Speculative frames
  // are replayed when the real inputs arrive, and a hit must not sound twice.
  #once(key, frame, window) {
    const last = this.seen.get(key);
    this.seen.set(key, frame);
    return last === undefined || Math.abs(frame - last) > window;
  }

  // points is a fighter's health as the server has counted it. The state on screen runs a few frames
  // ahead and may show a blow that turns out to be blocked; a bar must not lose health and get it back.
  points(state, i) {
    const c = this.match.confirmed;
    return (c && c.round === state.round ? c : state).p[i].health;
  }

  #events(a, b) {
    const { fx, audio } = this;
    if (a.round !== b.round) { this.seen.clear(); this.trail = [1, 1]; this.combo.forEach((c) => { c.n = 0; c.show = 0; }); this.mem = [this.#freshMemory(), this.#freshMemory()]; this.cam = null; this.koAt = null; }
    for (let i = 0; i < 2; i++) {
      const o = 1 - i, p = b.p[i], q = a.p[i], foe = b.p[o], mem = this.mem[i], pan = ((p.x / SUB - (this.cam ?? 0)) / W) * 1.6 - 0.8, x = p.x / SUB, y = p.y / SUB;
      const lost = q.health - p.health, used = [foe.move, a.p[o].move]; // the blow that landed may have been cancelled since: its damage tells
      const m = used.find((id) => this.moves[o][id]?.damage === lost) ?? (foe.move || a.p[o].move), heavy = HEAVY.has(m), dir = p.x >= foe.x ? 1 : -1;
      const at = this.#contact(foe, m, x);
      if (a.round === b.round && p.health < q.health && p.action === ACT.BLOCKSTUN) this.trailWait[i] = 12; // what a block costs
      else if (a.round === b.round && p.health < q.health && this.#once(`h${i}${p.health}`, b.frame, 30)) {
        const thrown = q.action === ACT.GRABBED || (p.action === ACT.KNOCKDOWN && foe.move === MOVE.THROW);
        // A combo hit lands while the last one still holds. The victim's stun is counted down before
        // blows are dealt, so one that ends on this very frame could have been a block.
        // Stun stands still once the round is over.
        const since = Math.max(0, (this.moves[o][m]?.hitstun ?? 0) - p.stun) + (b.phase === PHASE.ROUND_END ? this.data.rules.round_end_frames - b.phaseTimer : 0);
        const steps = b.frame - a.frame - since;
        const chain = !thrown && q.action === ACT.HITSTUN && q.stun > steps;
        this.combo[o].n = chain ? this.combo[o].n + 1 : 1;
        this.combo[o].show = this.combo[o].n > 1 ? 70 : 0;
        mem.hurt = !thrown && (m === MOVE.HP || m === MOVE.LK) ? 'gut' : 'high';
        mem.thrown = thrown;
        mem.stun = -1; // the pose starts afresh, even if the stun is as long as what was left
        this.trailWait[i] = 34;
        if (thrown) { audio.effect('slam', pan); this.#jolt(4); fx.add('heavy', x + dir * 10, 30); }
        else {
          audio.effect(heavy ? 'hitBig' : 'hit', pan);
          fx.add(heavy ? 'heavy' : 'light', at[0], at[1]);
          fx.burst(at[0], at[1], dir, heavy ? 9 : 4, CHIPS[foe.char], p.health);
          this.mem.forEach((k) => { k.hold = heavy ? 6 : 3; });
          mem.jolt = heavy ? 8 : 4; mem.white = heavy ? 3 : 0;
          if (heavy) this.#jolt(3);
        }
      }
      if (p.action === ACT.BLOCKSTUN && (q.action !== ACT.BLOCKSTUN || p.stun > q.stun || lost > 0) && this.#once(`b${i}`, b.frame, 8)) {
        audio.effect('block', pan, heavy ? 0.8 : 1);
        fx.add('guard', at[0], at[1]);
        this.mem.forEach((k) => { k.hold = heavy ? 4 : 2; });
      }
      if (p.action === ACT.MOVE) {
        const s = this.moves[i][p.move].startup, before = q.action === ACT.MOVE && q.move === p.move && q.actionFrame < p.actionFrame ? q.actionFrame : -1;
        if (before < s - 1 && p.actionFrame >= s - 1 && p.actionFrame < s + 3 && this.#once(`w${i}${p.move}`, b.frame, 8)) audio.effect(HEAVY.has(p.move) ? 'whiffBig' : 'whiff', pan);
      }
      if (p.action === ACT.AIR && p.vy > 0 && q.y === 0 && this.#once(`j${i}`, b.frame, 12)) { audio.effect('jump', pan); fx.add('dust', x - 8, 4, { vx: -0.6 }); fx.add('dust', x + 8, 4, { vx: 0.6 }); }
      if (p.action === ACT.LANDING && q.action !== ACT.LANDING && this.#once(`l${i}`, b.frame, 12)) { audio.effect('land', pan); fx.add('dust', x - 10, 3, { vx: -0.8 }); fx.add('dust', x + 10, 3, { vx: 0.8 }); }
      if (p.action === ACT.KNOCKDOWN && q.action === ACT.HITSTUN && this.#once(`d${i}`, b.frame, 20)) { mem.thrown = false; audio.effect('slam', pan); this.#jolt(2); for (const s of [-1, 1]) fx.add('dust', x + s * 20, 4, { vx: s }); }
      if (p.action === ACT.GRABBED && q.action !== ACT.GRABBED && this.#once(`g${i}`, b.frame, 12)) audio.effect('grab', pan);
      if (i === 0 && p.action === ACT.THROW_TECH && q.action !== ACT.THROW_TECH && this.#once('t', b.frame, 20)) { audio.effect('tech', pan); fx.add('tech', (p.x + foe.x) / 2 / SUB, 52); }
    }
    if (b.phase === PHASE.FIGHT && a.phase === PHASE.INTRO && this.#once('go', b.frame, 60)) { this.#say('FIGHT!', HOT, 46); audio.effect('bell'); }
    if (b.phase >= PHASE.ROUND_END && a.phase < PHASE.ROUND_END) this.#roundOver(b);
    if (b.phase === PHASE.FIGHT) {
      const s = Math.ceil(b.roundTimer / 60);
      if (s <= 10 && s !== Math.ceil(a.roundTimer / 60) && this.#once(`c${s}`, b.frame, 90)) audio.effect('tick');
    }
  }

  // contact estimates where a strike met its target: the overlap of its hit box with the body.
  #contact(att, move, x) {
    const m = this.data.characters[att.char].moves[Math.max(0, move - 1)], hit = m?.frames.find((f) => f.hit)?.hit[0] ?? [10, 40, 30, 20];
    const reach = Math.min((hit[0] + hit[2]) * 0.86, Math.abs(x - att.x / SUB) - 4);
    return [att.x / SUB + att.facing * Math.max(hit[0], reach), Math.max(8, att.y / SUB + hit[1] + hit[3] / 2)];
  }
  #jolt(n) { if (this.options.flash) this.shake = Math.max(this.shake, n * 3); }
  #say(str, bank, time, height = 46) { this.banner = { str, bank, time, height, age: 0 }; }

  #roundOver(s) {
    const ko = s.p.map((p) => p.health <= 0), { audio } = this;
    this.koAt = this.t;
    if (ko[0] || ko[1]) {
      this.#say(ko[0] && ko[1] ? 'DOUBLE K.O.' : 'K.O.', HOT, 70, ko[0] && ko[1] ? 38 : 64);
      audio.effect('ko');
      if (this.options.flash) this.flash = 5;
      this.shake = this.options.flash ? 16 : 0;
    } else {
      this.#say(s.roundTimer === 0 ? 'TIME UP' : 'FORFEIT', STEELY, 70);
      audio.effect('bell');
    }
  }

  // update advances the presentation by one 60 Hz tick.
  update(state) {
    this.t++;
    if (this.curtain < 99) this.curtain++;
    if (!state) return;
    this.state = state;
    if (this.prev && state.frame !== this.prev.frame) {
      if (Math.abs(state.frame - this.prev.frame) < 60) this.#events(this.prev, state);
      else this.seen.clear();
    }
    const first = !this.prev || this.prev.round !== state.round;
    if (first && state.phase === PHASE.INTRO) {
      const { rounds_to_win: need, max_rounds: most } = this.data.rules, last = state.round >= most || state.p.every((p) => p.wins === need - 1);
      this.roundCard = last ? 'FINAL ROUND' : `ROUND ${state.round}`;
      this.audio.effect('slamText');
    }
    for (let i = 0; i < 2; i++) {
      const mem = this.mem[i], p = state.p[i];
      if (p.action !== mem.action || (p.action === ACT.HITSTUN && p.stun > mem.stun)) { mem.age = 0; if (p.action !== ACT.KNOCKDOWN) mem.thrown = false; mem.action = p.action; } else mem.age++;
      mem.stun = p.stun;
      if (mem.hold > 0) mem.hold--;
      if (mem.white > 0) mem.white--;
      if (mem.jolt > 0) mem.jolt--;
      const full = this.data.characters[p.char].health, now = this.points(state, i) / full;
      if (this.trail[i] < now || first) this.trail[i] = now;
      else if (this.trailWait[i] > 0) this.trailWait[i]--;
      else this.trail[i] = Math.max(now, this.trail[i] - 0.012);
      if (this.combo[i].show > 0) this.combo[i].show--;
    }
    this.fx.tick();
    if (this.shake > 0) this.shake--;
    if (this.flash > 0) this.flash--;
    if (this.banner && ++this.banner.age > this.banner.time) this.banner = null;
    this.#moveCamera(state);
    // The result of the round follows the knockout.
    if (this.koAt !== null && this.t - this.koAt === 78) {
      const r = state.roundResult, w = r === 1 ? 0 : 1;
      if (r === 3) this.#say('DRAW', STEELY, 60);
      else {
        const p = state.p[w], perfect = p.health === this.data.characters[p.char].health && state.p[1 - w].health <= 0;
        this.#say(this.mode === 'demo' ? this.names[w] : w === this.match.slot ? 'YOU WIN' : 'YOU LOSE', w === this.match.slot || this.mode === 'demo' ? GOLD : STEELY, 60, this.mode === 'demo' ? 32 : 44);
        this.perfect = perfect ? this.t : null;
      }
    }
    this.prev = state;
  }

  // The camera follows the middle of the fight. The rules let fighters part further than the
  // screen is wide; then it stays with this player and an arrow points to the other one.
  #moveCamera(s) {
    const own = s.p[this.match.slot].x / SUB, mid = (s.p[0].x + s.p[1].x) / 2 / SUB, keep = (c, room) => Math.max(own - room, Math.min(own + room, c)), c = keep(mid, 136);
    const want = Math.max(-MARGIN, Math.min(this.data.rules.arena_width - W + MARGIN, c - W / 2));
    this.cam = this.cam === null ? want : this.cam + (want - this.cam) * 0.22;
    if (Math.abs(want - this.cam) < 0.4) this.cam = want;
    this.cam = keep(this.cam + W / 2, 150) - W / 2;
  }

  draw(v) {
    const s = this.state;
    if (!s) return;
    const cam = Math.round(this.cam), over = s.phase >= PHASE.ROUND_END;
    this.stage.animate(v.pal, this.t);
    this.stage.draw(v, cam, this.t, over || this.combo.some((c) => c.show > 0));
    // The world goes dark around a knockout, through the palette: a mesh would clash with the
    // dithering of the scenery and flicker whenever the camera moves by a pixel.
    const since = this.koAt === null ? 99 : this.t - this.koAt;
    v.dim = this.options.flash && since < 30 ? Math.min(10, 30 - since) : 0;
    const order = [0, 1].sort((a, b) => this.#depth(s.p[a]) - this.#depth(s.p[b]));
    const poses = [0, 1].map((i) => this.#pose(s, i));
    for (const i of [0, 1]) { // shadows
      const x = this.#x(s, i, poses[i]) - cam, up = s.p[i].y / SUB + poses[i].dy, half = Math.max(9, 25 - up / 7);
      for (let y = -4; y <= 4; y++) { const w = Math.round(half * Math.sqrt(1 - (y / 5) ** 2)); v.mesh(x - w, GROUND + y, w * 2, 1, C.INK); }
    }
    for (const i of order) {
      const p = s.p[i], mem = this.mem[i], pose = poses[i], jolt = mem.jolt > 0 && this.options.flash ? (mem.jolt & 2 ? 1 : -1) * Math.ceil(mem.jolt / 4) : 0;
      v.sprite(sprite(p.char, pose.name), this.#x(s, i, pose) - cam + jolt, GROUND - Math.round(p.y / SUB + pose.dy), i ? P2 : P1, { flip: p.facing < 0, solid: mem.white > 0 && this.options.flash ? C.WHITE : -1 });
    }
    this.fx.draw(v, cam, GROUND);
    if (this.boxes) this.#drawBoxes(v, s, cam);
    this.#arrows(v, s, cam);
    v.ox = this.shake ? [0, 1, 0, -1][this.shake & 3] : 0;
    v.oy = this.shake ? Math.round(((this.shake & 2 ? 1 : -1) * this.shake) / 4) : 0;
    v.whiten = this.flash ? this.flash * 3 : 0;
    this.#hud(v, s);
    this.#captions(v, s);
    if (this.curtain < 58) this.#versusCard(v);
  }

  #depth(p) { return p.action === ACT.MOVE || p.action === ACT.THROW_HOLD ? 1 : p.action >= ACT.HITSTUN ? -1 : 0; }
  #x(s, i, pose) { return Math.max(24, Math.min(this.data.rules.arena_width - 24, s.p[i].x / SUB + pose.dx * s.p[i].facing)); }
  #pose(s, i) {
    const mem = this.mem[i];
    if (mem.hold > 0 && mem.held && s.phase === PHASE.FIGHT) {
      if (!mem.frozen) mem.frozen = this.#fresh(s, i); // the pose at the moment of contact
      return mem.frozen;
    }
    mem.frozen = null;
    mem.held = this.#fresh(s, i);
    if (s.phase === PHASE.FIGHT) mem.last = mem.held.name;
    return mem.held;
  }
  #fresh(s, i) { return poseFor(s, i, this.moves[i], this.mem[i], this.t); }

  #arrows(v, s, cam) {
    const o = 1 - this.match.slot, x = s.p[o].x / SUB - cam, blink = this.t & 16;
    if (x < -8 || x > W + 8) {
      const left = x < 0, X = left ? 6 : W - 14;
      if (blink) say(v, left ? '<' : '>', X, 126, C.YELLOW, 0);
      say(v, `${o + 1}P`, left ? 4 : W - 20, 136, C.WHITE, 0);
    }
    // Whose fighter is mine: shown while a round starts.
    if (this.mode !== 'demo' && (s.phase === PHASE.INTRO || (s.phase === PHASE.FIGHT && this.data.rules.round_frames - s.roundTimer < 90))) {
      const p = s.p[this.match.slot], X = Math.round(p.x / SUB - cam), y = GROUND + 6 + ((this.t >> 3) & 1);
      for (let i = 0; i < 4; i++) v.rect(X - i, y + i, 1 + i * 2, 1, C.YELLOW);
      say(v, 'YOU', X, y + 6, C.YELLOW);
    }
  }

  #hud(v, s) {
    for (let i = 0; i < 2; i++) {
      const p = s.p[i], full = this.data.characters[p.char].health, health = this.points(s, i);
      // A bar shows the share of health left, which is also what decides at time up.
      const x0 = i ? W / 2 + 18 : W / 2 - 18 - BAR, now = Math.ceil((health / full) * BAR), was = Math.ceil(this.trail[i] * BAR), low = health / full <= 0.25;
      v.rect(x0 - 2, BAR_Y - 2, BAR + 4, 13, C.INK); v.rect(x0 - 1, BAR_Y - 1, BAR + 2, 11, C.CREAM); v.rect(x0, BAR_Y, BAR, 9, C.MAROON);
      // Bars drain from the outside towards the clock.
      const seg = (n, c, d) => { const x = i ? x0 : x0 + BAR - n; v.rect(x, BAR_Y, n, 2, d[0]); v.rect(x, BAR_Y + 2, n, 5, c); v.rect(x, BAR_Y + 7, n, 2, d[1]); };
      if (was > now) seg(was, C.RED, [C.ORANGE, C.MAROON]);
      if (now) low && this.t & 8 ? seg(now, C.ORANGE, [C.CREAM, C.RED]) : seg(now, low ? C.ORANGE : C.YELLOW, [C.CREAM, C.ORANGE]);
      const edge = i ? x0 + BAR : x0;
      if (s.phase === PHASE.ROUND_END && s.roundTimer === 0) say(v, shares(s.p.map((q, k) => this.points(s, k) / this.data.characters[q.char].health))[i], edge, 40, s.roundResult & (1 << i) ? C.YELLOW : C.GREY, i); // what decided it
      say(v, this.names[i], edge, 28, C.WHITE, i);
      for (let k = 0; k < this.data.rules.rounds_to_win; k++) this.#lamp(v, i ? W / 2 + 22 + k * 11 : W / 2 - 30 - k * 11, 28, k < p.wins);
      const name = this.mode === 'practice' && i === 1 ? 'CPU' : this.mode === 'demo' ? 'CPU' : i === this.match.slot ? `${i + 1}P YOU` : `${i + 1}P`;
      say(v, name, edge, 4, i === this.match.slot && this.mode !== 'demo' ? C.YELLOW : C.GREY, i);
      const c = this.combo[i];
      if (c.show > 0 && c.n > 1) { const slide = Math.max(0, c.show - 62) * 9; const X = i ? W - 12 + slide : 12 - slide; const g = big(String(c.n), 22, { slant: 0.15, depth: 2 }); v.sprite(g, X + (i ? -50 : 10), 62, HOT); say(v, 'HITS', X + (i ? -18 : 40), 60, C.YELLOW); }
    }
    const secs = Math.min(99, Math.ceil(s.roundTimer / 60)), hot = secs <= 10 && s.phase === PHASE.FIGHT;
    v.rect(W / 2 - 16, 4, 32, 25, C.INK); v.rect(W / 2 - 15, 5, 30, 23, C.CREAM); v.rect(W / 2 - 14, 6, 28, 21, C.NAVY);
    v.sprite(big(String(secs).padStart(2, '0'), 14, { slant: 0, depth: 0, gap: 1.2, stretch: 0.95 }), W / 2, 16, hot && this.t & 16 ? HOT : hot ? GOLD : STEELY);
    if (this.mode === 'online') this.#link(v);
    if (this.mode === 'demo' && this.t & 32) say(v, 'PRESS START', W / 2, 206, C.YELLOW);
    if (this.mode === 'demo') say(v, 'DEMO', W / 2, 44, C.WHITE);
  }
  // Rounds won are lit lamps.
  #lamp(v, x, y, lit) {
    v.rect(x + 1, y - 1, 6, 9, C.INK); v.rect(x + 2, y, 4, 1, C.GREY); v.rect(x + 2, y + 6, 4, 1, C.GREY);
    v.rect(x + 2, y + 1, 4, 5, lit ? C.ORANGE : C.DARK);
    if (lit) { v.rect(x + 3, y + 2, 2, 3, C.YELLOW); if (this.t & 8) v.plot(x + 3, y + 2, C.WHITE); }
  }
  #link(v) {
    const { rtt } = this.match, bars = rtt === null ? 0 : rtt < 50 ? 4 : rtt < 90 ? 3 : rtt < 140 ? 2 : 1;
    say(v, 'LINK', W - 22, 212, C.GREY, 1);
    for (let k = 0; k < 4; k++) v.rect(W - 19 + k * 4, 218 - k * 2, 3, 2 + k * 2, k < bars ? (bars > 2 ? C.GREEN : bars === 2 ? C.YELLOW : C.RED) : C.DARK);
  }

  #captions(v, s) {
    if (s.phase === PHASE.INTRO && this.roundCard) {
      const k = this.data.rules.intro_frames - s.phaseTimer, from = this.mode === 'online' && s.round === 1 ? 40 : 4;
      if (k >= from) this.#stamp(v, this.roundCard, STEELY, 38, k - from);
    } else if (this.banner) this.#stamp(v, this.banner.str, this.banner.bank, this.banner.height, this.banner.age);
    if (this.perfect && this.t - this.perfect > 8 && this.t - this.perfect < 60 && s.phase >= PHASE.ROUND_END) say(v, 'PERFECT', W / 2, 130, this.t & 4 ? C.YELLOW : C.WHITE, 0.5, 2);
    const m = this.match;
    if (m.status === 'lost') {
      const left = Math.max(0, Math.ceil((GRACE_MS - (m.now() - m.lostAt)) / 1000));
      panel(v, 92, 84, 200, 58);
      say(v, m.failure === 'slow' ? 'TOO MANY LATE INPUTS' : 'CONNECTION LOST', W / 2, 92, C.YELLOW);
      say(v, left ? `RECONNECTING  ${left}` : 'ROUND FORFEITED', W / 2, 106, C.WHITE);
      say(v, left ? 'YOU LOSE THE ROUND AT 0' : 'STILL TRYING', W / 2, 122, C.GREY);
    } else if (m.peerLeftAt !== null && s.phase < PHASE.ROUND_END) {
      const left = Math.max(0, Math.ceil((GRACE_MS - (m.now() - m.peerLeftAt)) / 1000));
      say(v, 'OPPONENT DISCONNECTED', W / 2, 46, C.YELLOW); say(v, left ? `WAITING  ${left}` : 'WAITING', W / 2, 58, C.WHITE);
    }
  }
  // stamp slams a caption in: huge, large, then its size with a little rebound.
  #stamp(v, str, bank, height, age) {
    const h = age < 2 ? height * 1.9 : age < 4 ? height * 1.4 : age < 6 ? height * 0.92 : height;
    v.sprite(big(str, Math.round(h)), W / 2, 100, bank);
  }

  #versusCard(v) { // two halves that part when the round begins
    const k = this.curtain, gone = Math.max(0, k - 40) * 14;
    for (const i of [0, 1]) {
      const dx = i ? gone : -gone;
      for (let y = 0; y < 224; y++) { const cut = 192 + (112 - y) * 0.35, a = i ? cut + dx : 0, b = i ? W : cut + dx; if (b > a) v.rect(a, y, b - a, 1, (y >> 2) % 2 ? (i ? C.MAROON : C.NAVY) : (i ? C.INK : C.BLACK)); }
      v.sprite(this.cards[i], (i ? 292 : 92) + dx + (i ? 1 : -1) * Math.max(0, 8 - k) * 20, 196, i ? P2 : P1, { flip: i === 1 });
      say(v, this.names[i], (i ? 292 : 92) + dx, 204, i === this.match.slot ? C.YELLOW : C.WHITE);
    }
    if (k > 8 && k < 44) v.sprite(big('VS', k < 11 ? 80 : 52), W / 2, 104, GOLD);
  }

  // drawBoxes shows the data's hit and hurt boxes in practice mode.
  #drawBoxes(v, s, cam) {
    for (const p of s.p) {
      const c = this.data.characters[p.char], m = p.action === ACT.MOVE ? c.moves.find((q) => MOVE_IDS.indexOf(q.id) === p.move) : null, f = m?.frames.find((q) => p.actionFrame >= q.from && p.actionFrame <= q.to);
      const hurt = f ? f.hurt : p.action === ACT.KNOCKDOWN ? c.down_hurt : p.y > 0 || p.vy > 0 ? c.air_hurt : p.crouching ? c.crouch_hurt : c.stand_hurt;
      for (const [set, color] of [[hurt, C.CYAN], [f?.hit ?? [], C.RED]]) for (const [x, y, w, h] of set) {
        const X = Math.round(p.x / SUB + (p.facing > 0 ? x : -x - w) - cam), Y = GROUND - Math.round(p.y / SUB) - y - h;
        v.rect(X, Y, w, 1, color); v.rect(X, Y + h - 1, w, 1, color); v.rect(X, Y, 1, h, color); v.rect(X + w - 1, Y, 1, h, color);
      }
    }
  }
}
