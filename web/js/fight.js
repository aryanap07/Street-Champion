// The fight as seen and heard. It reads states from a match (online or local) and never changes
// them; everything here - sparks, shake, held poses, the fall after a knockout - is presentation.
import { W, H } from './gfx.js';
import { GROUND, MARGIN, STAGES, afar, stage } from './art/stages.js';
import { light } from './art/hours.js';
import { FIGHTERS, mugshot, poseFor, sprite } from './anim.js';
import { ZOOM } from './art/rig.js';
import { Figure } from './loose.js';
import { ACT, MOVE, MOVE_IDS, PHASE, SUB } from './sim.js';
import { Effects } from './fx.js';
import { C, GOLD, HOT, P1, P2, SEAT_BANK, SEAT_COLOR, STEELY, big, fit, loadFighters, panel, say, namesOf, winners } from './ui.js';
import { GRACE_MS } from './session.js';

const HEAVY = new Set([MOVE.HP, MOVE.HK]);
const BAR = 140, BAR_Y = 15;
const BACK = 2, LIFT = 20; // scenery stands a shade darker than the fighters; how far the camera looks up
const tall = (char) => Math.round((FIGHTERS[char].POSES.stance.sh[1] + 31) * ZOOM) + 6; // up to the name above a fighter's head
const CHIPS = [[6, 7, 1], [2, 3, 1], [6, 1, 4], [4, 5, 12], [4, 5, 13], [6, 7, 1], [2, 13, 1], [3, 5, 1]]; // steel, iron sparks, paper, rose and gold, petals, brass, gold dust, embers

// shares writes two shares of health as percentages, with as many decimals as it takes to tell
// different ones apart.
export function shares(two) {
  for (let n = 0; ; n++) {
    const out = two.map((x) => `${(Math.floor(x * 100 * 10 ** n + 1e-9) / 10 ** n).toFixed(n)}%`);
    if (n === 3 || two[0] === two[1] || out[0] !== out[1]) return out;
  }
}

// formatOf gives the rules that depend on the number of players.
export function formatOf(rules, n) {
  if (n === 2) return { left: 0, right: rules.arena_width, need: rules.rounds_to_win, most: rules.max_rounds, frames: rules.round_frames };
  const { walls, sizes } = rules.brawl, f = sizes[n - 3];
  return { left: walls[0], right: walls[1], need: f.rounds_to_win, most: f.max_rounds, frames: f.round_frames };
}

export class FightView {
  // data is {characters: [json, ...], rules}. mode is 'online', 'practice' or 'demo';
  // cards are the portraits of the versus card: [calm, furious] for each player.
  constructor({ match, data, audio, options, mode, cards }) {
    Object.assign(this, { match, data, audio, options, mode, cards });
    this.n = match.chars.length;
    this.brawl = this.n > 2; // everybody against everybody
    this.format = formatOf(data.rules, this.n);
    this.moves = match.chars.map((c) => Object.fromEntries(data.characters[c].moves.map((m) => [MOVE_IDS.indexOf(m.id), m])));
    const place = Number(match.seed % BigInt(STAGES));
    this.stage = stage(place);
    this.song = place === 4 || place > 5 ? 'midnight' : ['quay', 'tallow'][place % 2];
    this.fx = new Effects();
    this.t = 0;
    this.cam = null;
    this.prev = null;
    this.mem = this.#each(() => this.#freshMemory());
    this.hour = null; // the time of day: each round is a later one
    this.trail = this.#each(() => 1); this.trailWait = this.#each(() => 0);
    this.combo = this.#each(() => ({ n: 0, show: 0 }));
    this.news = null; // who has just been knocked out of a brawl
    this.seen = new Map();
    this.names = namesOf(data.characters, match.chars, match.names);
    this.shake = 0; this.flash = 0;
    this.banner = null;
    this.boxes = false;
    this.koAt = null;
    this.curtain = mode === 'online' ? 0 : 99; // online matches start at once, so the versus card is short
  }
  #each(f) { return Array.from({ length: this.n }, (_, i) => f(i)); }
  #freshMemory() { return { action: -1, age: 0, hurt: 'high', thrown: false, held: null, hold: 0, last: 'stance', white: 0, jolt: 0 }; }

  loadPalette(v) {
    loadFighters(v, this.match.chars);
    for (const c of this.match.chars) for (const mood of ['set', 'fury', 'win', 'lose']) mugshot(c, mood); // before the first bell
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
    if (a.round !== b.round) { this.seen.clear(); this.trail = this.#each(() => 1); this.combo.forEach((c) => { c.n = 0; c.show = 0; }); this.mem = this.#each(() => this.#freshMemory()); this.news = null; this.cam = null; this.koAt = null; }
    for (let i = 0; i < this.n; i++) {
      const p = b.p[i], q = a.p[i];
      if (this.brawl && q.health <= 0 && a.round === b.round) continue; // lies there until the next round
      const o = this.#rival(a, b, i), foe = b.p[o], mem = this.mem[i], pan = (((p.x / SUB) * ZOOM - (this.cam ?? 0)) / W) * 1.6 - 0.8, x = p.x / SUB;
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
          for (const k of [i, o]) this.mem[k].hold = heavy ? 6 : 3;
          mem.jolt = heavy ? 8 : 4; mem.white = heavy ? 2 : 0;
          if (heavy) this.#jolt(3);
        }
      }
      if (p.action === ACT.BLOCKSTUN && (q.action !== ACT.BLOCKSTUN || p.stun > q.stun || lost > 0) && this.#once(`b${i}`, b.frame, 8)) {
        audio.effect('block', pan, heavy ? 0.8 : 1);
        fx.add('guard', at[0], at[1]);
        for (const k of [i, o]) this.mem[k].hold = heavy ? 4 : 2;
      }
      if (p.action === ACT.MOVE) {
        const s = this.moves[i][p.move].startup, before = q.action === ACT.MOVE && q.move === p.move && q.actionFrame < p.actionFrame ? q.actionFrame : -1;
        if (before < s - 1 && p.actionFrame >= s - 1 && p.actionFrame < s + 3 && this.#once(`w${i}${p.move}`, b.frame, 8)) audio.effect(HEAVY.has(p.move) ? 'whiffBig' : 'whiff', pan);
      }
      if (p.action === ACT.AIR && p.vy > 0 && q.y === 0 && this.#once(`j${i}`, b.frame, 12)) { audio.effect('jump', pan); fx.add('dust', x - 8, 4, { vx: -0.6 }); fx.add('dust', x + 8, 4, { vx: 0.6 }); }
      if (p.action === ACT.LANDING && q.action !== ACT.LANDING && this.#once(`l${i}`, b.frame, 12)) { audio.effect('land', pan); fx.add('dust', x - 10, 3, { vx: -0.8 }); fx.add('dust', x + 10, 3, { vx: 0.8 }); }
      if (p.action === ACT.KNOCKDOWN && q.action === ACT.HITSTUN && this.#once(`d${i}`, b.frame, 20)) { mem.thrown = false; audio.effect('slam', pan); this.#jolt(2); for (const s of [-1, 1]) fx.add('dust', x + s * 20, 4, { vx: s }); }
      if (p.action === ACT.GRABBED && q.action !== ACT.GRABBED && this.#once(`g${i}`, b.frame, 12)) audio.effect('grab', pan);
      if (i < o && p.action === ACT.THROW_TECH && q.action !== ACT.THROW_TECH && this.#once('t', b.frame, 20)) { audio.effect('tech', pan); fx.add('tech', (p.x + foe.x) / 2 / SUB, 52); }
    }
    if (this.brawl && a.round === b.round && b.phase === PHASE.FIGHT) {
      b.p.forEach((p, i) => {
        if (p.health > 0 || a.p[i].health <= 0 || !this.#once(`k${i}`, b.frame, 60)) return;
        this.news = { str: i === this.match.slot && this.mode !== 'demo' ? 'YOU ARE OUT' : `${this.names[i]} IS OUT`, color: SEAT_COLOR[i], age: 0 };
        audio.effect('ko', 0, 0.7); this.#jolt(4);
      });
    }
    if (b.phase === PHASE.FIGHT && a.phase === PHASE.INTRO && this.#once('go', b.frame, 60)) { this.#say('FIGHT!', HOT, 46); audio.effect('bell'); }
    if (b.phase >= PHASE.ROUND_END && a.phase < PHASE.ROUND_END) this.#roundOver(b);
    if (b.phase === PHASE.FIGHT) {
      const s = Math.ceil(b.roundTimer / 60);
      if (s <= 10 && s !== Math.ceil(a.roundTimer / 60) && this.#once(`c${s}`, b.frame, 90)) audio.effect('tick');
    }
  }

  // rival tells who has just done something to player i: in a duel the other one, in a brawl whoever
  // holds them or has just landed a move, else the nearest.
  #rival(a, b, i) {
    if (!this.brawl) return 1 - i;
    const p = b.p[i], q = a.p[i];
    if (q.action === ACT.GRABBED || q.action === ACT.THROW_HOLD) return q.other;
    if (p.action === ACT.GRABBED || p.action === ACT.THROW_HOLD) return p.other;
    const rank = (k) => {
      const o = b.p[k], was = a.p[k], landed = o.contact && (!was.contact || was.move !== o.move);
      return (landed ? 0 : o.contact ? 1000 : was.health > 0 ? 2000 : 3000) + Math.abs(o.x - p.x) / SUB;
    };
    return this.#each((k) => k).filter((k) => k !== i).sort((k, m) => rank(k) - rank(m))[0];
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
    const { audio } = this, won = winners(s.roundResult);
    const all = s.p.every((p) => p.health <= 0), ko = all || s.p.every((p, i) => p.health <= 0 || won.length === 1 && won[0] === i);
    this.koAt = this.t;
    this.news = null;
    if (ko) {
      this.#say(all ? 'DOUBLE K.O.' : 'K.O.', HOT, 70, all ? 38 : 64);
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
      const { need, most } = this.format, last = state.round >= most || state.p.every((p) => p.wins === need - 1);
      this.roundCard = last ? 'FINAL ROUND' : `ROUND ${state.round}`;
      this.audio.effect('slamText');
    }
    if (this.news && ++this.news.age > 110) this.news = null;
    for (let i = 0; i < this.n; i++) {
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
      const [w, more] = winners(state.roundResult);
      if (more !== undefined) this.#say('DRAW', STEELY, 60);
      else {
        const p = state.p[w], perfect = p.health === this.data.characters[p.char].health && state.p.every((o, i) => i === w || o.health <= 0);
        if (this.brawl && (w !== this.match.slot || this.mode === 'demo')) this.winner = { i: w, t: this.t };
        else this.#say(this.mode === 'demo' ? this.names[w] : w === this.match.slot ? 'YOU WIN' : 'YOU LOSE', w === this.match.slot || this.mode === 'demo' ? GOLD : STEELY, 60, this.mode === 'demo' ? 32 : 44);
        this.perfect = perfect ? this.t : null;
      }
    }
    this.prev = state;
  }

  // The camera follows the middle of the fight. The rules let fighters part further than the
  // screen is wide; then it stays with this player and an arrow points to the other one.
  #moveCamera(s) {
    const at = (p) => (p.x / SUB) * ZOOM, up = this.brawl ? s.p.filter((p, i) => p.health > 0 || i === this.match.slot).map(at) : s.p.map(at); // in a brawl, whoever is still in it
    const own = at(s.p[this.match.slot]), mid = (Math.min(...up) + Math.max(...up)) / 2, keep = (c, room) => Math.max(own - room, Math.min(own + room, c)), c = keep(mid, this.brawl ? 176 : 136); // in a brawl those at both walls just fit
    const want = Math.max(this.format.left * ZOOM - MARGIN, Math.min(this.format.right * ZOOM - W + MARGIN, c - W / 2));
    this.cam = this.cam === null ? want : this.cam + (want - this.cam) * 0.22;
    if (Math.abs(want - this.cam) < 0.4) this.cam = want;
    this.cam = keep(this.cam + W / 2, this.brawl ? 178 : 150) - W / 2;
  }

  draw(v) {
    const s = this.state;
    if (!s) return;
    const cam = Math.round(this.cam), over = s.phase >= PHASE.ROUND_END;
    const hour = Math.max(0, s.round - 1), run = this.t !== this.drawn; // nothing moves during a pause
    if (run) this.hour = this.hour === null ? hour : this.hour + Math.max(-1 / 90, Math.min(1 / 90, hour - this.hour));
    this.drawn = this.t;
    light(v, this.stage, this.t, this.hour);
    this.stage.draw(v, afar(cam), this.t, over || this.combo.some((c) => c.show > 0));
    // The world goes dark around a knockout, through the palette: a mesh would clash with the
    // dithering of the scenery and flicker whenever the camera moves by a pixel.
    const since = this.koAt === null ? 99 : this.t - this.koAt;
    v.dim = Math.max(BACK, this.options.flash && since < 30 ? Math.min(10, 30 - since) : 0);
    // The camera looks up a little after whoever jumps high; the top line of the scenery fills the rest.
    const lift = Math.round(Math.max(0, Math.min(LIFT, (Math.max(...s.p.map((p) => p.y)) / SUB - 40) * 0.45)));
    if (lift) { v.px.copyWithin(lift * W, 0, (H - lift) * W); for (let y = 1; y < lift; y++) v.px.copyWithin(y * W, 0, W); }
    if (this.brawl) this.#columns(v, s); else this.#hud(v, s); // behind the fighters: at the top of a jump a face counts for more than a bar
    v.down = lift;
    const seats = this.#each((i) => i), order = [...seats].sort((a, b) => this.#depth(s.p[a]) - this.#depth(s.p[b]));
    const poses = seats.map((i) => this.#pose(s, i));
    for (const i of seats) { // shadows
      const x = this.#x(s, i, poses[i]) - cam, up = s.p[i].y / SUB + poses[i].dy, half = Math.max(9, 25 - up / 7) * ZOOM;
      for (let y = -5; y <= 5; y++) { const w = Math.round(half * Math.sqrt(1 - (y / 6) ** 2)); v.mesh(x - w, GROUND + y, w * 2, 1, C.INK); }
    }
    for (const i of order) {
      const p = s.p[i], mem = this.mem[i], pose = poses[i], jolt = mem.jolt > 0 && this.options.flash ? (mem.jolt & 2 ? 1 : -1) * Math.ceil(mem.jolt / 4) : 0;
      const x = this.#x(s, i, pose);
      Figure.on(this, i, p.char, FIGHTERS[p.char]).show(v, sprite(p.char, pose.name), x - cam + jolt, GROUND, SEAT_BANK[i], { up: p.y / SUB + pose.dy, world: x / ZOOM, still: !run || mem.hold > 0, wind: this.stage.wind, flip: p.facing < 0, solid: mem.white > 0 && this.options.flash ? C.WHITE : -1, mesh: p.safe > 0 && s.phase === PHASE.FIGHT }); // see-through while nothing can hit
    }
    this.stage.near?.(v, afar(cam), this.t);
    this.fx.draw(v, cam, GROUND);
    if (this.boxes) this.#drawBoxes(v, s, cam);
    if (this.brawl) this.#tags(v, s, cam, poses); else this.#arrows(v, s, cam);
    v.down = 0;
    if (this.mode === 'online') this.#link(v);
    v.ox = this.shake ? [0, 1, 0, -1][this.shake & 3] : 0;
    v.oy = this.shake ? Math.round(((this.shake & 2 ? 1 : -1) * this.shake) / 4) : 0;
    v.whiten = this.flash ? this.flash * 3 : 0;
    if (this.brawl) this.#notes(v, s); else if (this.mode === 'demo') { say(v, 'DEMO', W / 2, 44, C.WHITE); if (this.t & 32) say(v, 'PRESS START', W / 2, 206, C.YELLOW); }
    this.#captions(v, s);
    if (this.keys && s.round === 1 && s.phase <= PHASE.FIGHT && this.t < 60 * 12 && this.match.peerLeftAt === null) {
      const k = this.keys();
      const y = this.brawl ? 64 : 40;
      panel(v, 76, y, 232, 30);
      say(v, `PUNCH ${k.lp} ${k.hp}   KICK ${k.lk} ${k.hk}`, W / 2, y + 6, C.CREAM); say(v, `THROW ${k.throw}   BLOCK ${k.block}`, W / 2, y + 17, C.CREAM);
    }
    if (this.curtain < 58) this.#versusCard(v);
  }

  #depth(p) { return p.health <= 0 ? -2 : p.action === ACT.MOVE || p.action === ACT.THROW_HOLD ? 1 : p.action >= ACT.HITSTUN ? -1 : 0; }
  // x is where a fighter is drawn, in pixels from the left wall.
  #x(s, i, pose) { return Math.max(this.format.left + 24, Math.min(this.format.right - 24, s.p[i].x / SUB + pose.dx * s.p[i].facing)) * ZOOM; }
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
    const o = 1 - this.match.slot, x = (s.p[o].x / SUB) * ZOOM - cam, blink = this.t & 16;
    if (x < -8 || x > W + 8) {
      const left = x < 0, X = left ? 6 : W - 14;
      if (blink) say(v, left ? '<' : '>', X, 126, C.YELLOW, 0);
      say(v, `${o + 1}P`, left ? 4 : W - 20, 136, C.WHITE, 0);
    }
    // Whose fighter is mine: shown while a round starts.
    if (this.mode !== 'demo' && (s.phase === PHASE.INTRO || (s.phase === PHASE.FIGHT && this.format.frames - s.roundTimer < 90))) {
      const p = s.p[this.match.slot], X = Math.round((p.x / SUB) * ZOOM - cam), y = GROUND + 6 + ((this.t >> 3) & 1);
      for (let i = 0; i < 4; i++) v.rect(X - i, y + i, 1 + i * 2, 1, C.YELLOW);
      say(v, 'YOU', X, y + 6, C.YELLOW);
    }
  }

  // tags name the fighters of a brawl above their heads, and step aside for each other.
  #tags(v, s, cam, poses) {
    const taken = [], mine = this.mode === 'demo' ? -1 : this.match.slot;
    for (const i of this.#each((k) => k).sort((a, b) => (b === mine) - (a === mine) || s.p[a].x - s.p[b].x)) {
      const p = s.p[i];
      if (p.health <= 0 || s.phase >= PHASE.ROUND_END) continue;
      const x = Math.max(14, Math.min(W - 14, Math.round(this.#x(s, i, poses[i]) - cam)));
      let y = Math.max(66, GROUND - Math.round((p.y / SUB) * ZOOM) - tall(p.char));
      while (taken.some((q) => Math.abs(q.x - x) < 26 && Math.abs(q.y - y) < 9)) y -= 9;
      taken.push({ x, y });
      say(v, i === mine ? 'YOU' : `${i + 1}P`, x, y, SEAT_COLOR[i]);
      if (i === mine) for (let k = 0; k < 4; k++) v.rect(x - 3 + k, y + 9 + k, 7 - 2 * k, 1, C.YELLOW);
    }
  }

  // columns gives every player a column: name, health, rounds won and what else there is to say.
  #columns(v, s) {
    const wide = Math.floor(W / this.n), bar = wide - 12, timeUp = s.phase === PHASE.ROUND_END && s.roundTimer === 0, { match } = this;
    v.mesh(0, 0, W, 38, C.INK);
    for (let i = 0; i < this.n; i++) {
      const p = s.p[i], health = this.points(s, i) / this.data.characters[p.char].health, x = i * wide + 6, mine = i === match.slot && this.mode !== 'demo';
      const now = Math.ceil(health * bar), was = Math.ceil(this.trail[i] * bar), low = health <= 0.25;
      say(v, fit(this.names[i], wide - 10), x, 3, SEAT_COLOR[i], 0);
      v.rect(x - 2, 12, bar + 4, 12, C.INK); v.rect(x - 1, 13, bar + 2, 10, mine ? C.YELLOW : C.CREAM); v.rect(x, 14, bar, 8, C.MAROON);
      if (was > now) v.rect(x, 14, was, 8, C.RED);
      if (now) { const c = low && this.t & 8 ? C.RED : low ? C.ORANGE : C.YELLOW; v.rect(x, 14, now, 8, c); v.rect(x, 14, now, 2, C.CREAM); }
      const right = i >= this.n / 2; // the faces stand on the outside, clear of the clock
      this.#mug(v, s, i, right ? x + bar - 27 : x - 1, 28);
      for (let k = 0; k < this.format.need; k++) this.#lamp(v, right ? x + bar - 42 - k * 10 : x + 33 + k * 10, 27, k < p.wins);
      const gone = match.away[i] ?? null, left = gone === null ? 0 : Math.max(0, Math.ceil((GRACE_MS - (match.now() - gone)) / 1000));
      const [note, color] = health <= 0 ? ['OUT', C.RED] : timeUp ? [`${Math.floor(health * 100)}%`, (s.roundResult >> i) & 1 ? C.YELLOW : C.GREY] : gone !== null ? [`AWAY ${left || ''}`.trim(), C.GREY] : mine ? ['YOU', C.YELLOW] : ['', C.GREY];
      say(v, note, right ? x + bar - 32 : x + 33, 38, color, right ? 1 : 0);
    }
    this.#clock(v, s, 40);
  }
  #notes(v, s) {
    const { match } = this;
    const c = this.combo[match.slot];
    if (this.mode !== 'demo' && c.show > 0 && c.n > 1) { v.sprite(big(String(c.n), 22, { slant: 0.15, depth: 2 }), 22, 78, HOT); say(v, 'HITS', 52, 76, C.YELLOW); }
    if (this.news) { const w = this.news.str.length * 8 + 10; v.rect((W - w) / 2, 71, w, 13, C.INK); v.rect((W - w) / 2, 71, w, 1, this.news.color); say(v, this.news.str, W / 2, 74, this.news.color); }
    if (this.mode === 'demo') { say(v, 'DEMO', W / 2, 88, C.WHITE); if (this.t & 32) say(v, 'PRESS START', W / 2, 206, C.YELLOW); } else if (s.phase === PHASE.FIGHT && s.p[match.slot].health <= 0) say(v, 'YOU ARE BACK IN THE NEXT ROUND', W / 2, 212, C.CREAM);
  }

  // mug shows a fighter's face next to their health: angry while they attack, and how it hurts.
  #mug(v, s, i, x, y) {
    const p = s.p[i], over = s.phase >= PHASE.ROUND_END, won = over && (s.roundResult >> i) & 1, hurt = p.health <= 0 || (p.action >= ACT.HITSTUN && p.action !== ACT.BLOCKSTUN && !over);
    if (this.mem[i].face === undefined || this.t >= this.mem[i].until) { // a mood lasts long enough to be seen
      const mood = hurt || (over && !won) ? 'lose' : won ? 'win' : p.action === ACT.MOVE || this.combo[i].show > 0 ? 'fury' : 'set';
      if (mood !== this.mem[i].face) { this.mem[i].face = mood; this.mem[i].until = this.t + 22; }
    }
    v.rect(x - 2, y - 2, 32, 32, C.INK); v.rect(x - 1, y - 1, 30, 30, this.brawl ? SEAT_COLOR[i] : C.CREAM); v.rect(x, y, 28, 28, hurt ? C.MAROON : C.NAVY);
    v.sprite(mugshot(p.char, this.mem[i].face), x + 14, y + 28, SEAT_BANK[i], { flip: this.brawl ? i >= this.n / 2 : i === 1 });
    if (p.health <= 0) v.mesh(x, y, 28, 28, C.INK);
  }

  #clock(v, s, y) {
    const secs = Math.min(99, Math.ceil(s.roundTimer / 60)), hot = secs <= 10 && s.phase === PHASE.FIGHT;
    v.rect(W / 2 - 16, y, 32, 25, C.INK); v.rect(W / 2 - 15, y + 1, 30, 23, C.CREAM); v.rect(W / 2 - 14, y + 2, 28, 21, C.NAVY);
    v.sprite(big(String(secs).padStart(2, '0'), 14, { slant: 0, depth: 0, gap: 1.2, stretch: 0.95 }), W / 2, y + 12, hot && this.t & 16 ? HOT : hot ? GOLD : STEELY);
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
      this.#mug(v, s, i, i ? W - 31 : 3, 4);
      for (let k = 0; k < this.format.need; k++) this.#lamp(v, i ? W / 2 + 18 + k * 11 : W / 2 - 26 - k * 11, 28, k < p.wins);
      const name = this.mode === 'practice' && i === 1 ? 'CPU' : this.mode === 'demo' ? 'CPU' : i === this.match.slot ? `${i + 1}P YOU` : `${i + 1}P`;
      say(v, name, edge, 4, i === this.match.slot && this.mode !== 'demo' ? C.YELLOW : C.GREY, i);
      const c = this.combo[i];
      if (c.show > 0 && c.n > 1) { const slide = Math.max(0, c.show - 62) * 9; const X = i ? W - 12 + slide : 12 - slide; const g = big(String(c.n), 22, { slant: 0.15, depth: 2 }); v.sprite(g, X + (i ? -50 : 10), 62, HOT); say(v, 'HITS', X + (i ? -18 : 40), 60, C.YELLOW); }
    }
    this.#clock(v, s, 4);
  }
  // Rounds won are lit lamps.
  #lamp(v, x, y, lit) {
    v.rect(x + 1, y - 1, 6, 9, C.INK); v.rect(x + 2, y, 4, 1, C.GREY); v.rect(x + 2, y + 6, 4, 1, C.GREY);
    v.rect(x + 2, y + 1, 4, 5, lit ? C.ORANGE : C.DARK);
    if (lit) { v.rect(x + 3, y + 2, 2, 3, C.YELLOW); if (this.t & 8) v.plot(x + 3, y + 2, C.WHITE); }
  }
  #link(v) {
    const { rtt } = this.match, bars = rtt === null ? 0 : rtt < 50 ? 4 : rtt < 90 ? 3 : rtt < 140 ? 2 : 1;
    // No box: a thin dark edge is enough to tell it from what stands near the camera.
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1]]) say(v, 'LINK', W - 22 + x, 212 + y, C.INK, 1);
    say(v, 'LINK', W - 22, 212, C.GREY, 1);
    for (let k = 0; k < 4; k++) {
      v.rect(W - 20 + k * 4, 217 - k * 2, 5, 4 + k * 2, C.INK);
      v.rect(W - 19 + k * 4, 218 - k * 2, 3, 2 + k * 2, k < bars ? (bars > 2 ? C.GREEN : bars === 2 ? C.YELLOW : C.RED) : C.DARK);
    }
  }

  #captions(v, s) {
    if (s.phase === PHASE.INTRO && this.roundCard) {
      const k = this.data.rules.intro_frames - s.phaseTimer, from = this.mode === 'online' && s.round === 1 ? 40 : 4;
      if (k >= from) this.#stamp(v, this.roundCard, STEELY, 38, k - from);
      if (k >= from + 6 && s.round === 1) say(v, this.stage.name, W / 2, this.#captionAt() + 26, C.CREAM);
    } else if (this.banner) this.#stamp(v, this.banner.str, this.banner.bank, this.banner.height, this.banner.age);
    if (this.winner && this.t - this.winner.t < 60 && s.phase >= PHASE.ROUND_END) {
      const { i, t } = this.winner;
      say(v, this.names[i], W / 2, 74 - Math.max(0, 6 - (this.t - t)) * 4, SEAT_COLOR[i], 0.5, 2);
      say(v, s.p[i].wins >= this.format.need ? 'WINS THE FIGHT' : 'WINS THE ROUND', W / 2, 94, C.WHITE);
    }
    if (this.perfect && this.t - this.perfect > 8 && this.t - this.perfect < 60 && s.phase >= PHASE.ROUND_END) say(v, 'PERFECT', W / 2, this.brawl ? 130 : 96, this.t & 4 ? C.YELLOW : C.WHITE, 0.5, 2);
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
    } else if (m.peerLeftAt !== null && (this.t >> 5) % 3) say(v, 'YOUR OPPONENT HAS LEFT', W / 2, 206, C.YELLOW);
  }
  // stamp slams a caption in: huge, large, then its size with a little rebound.
  // It stands above the fighters' heads, unless something else is there.
  #stamp(v, str, bank, height, age) {
    const h = age < 2 ? height * 1.9 : age < 4 ? height * 1.4 : age < 6 ? height * 0.92 : height;
    v.sprite(big(str, Math.round(h)), W / 2, this.#captionAt(height), bank);
  }
  #captionAt(height = 38) { return this.brawl || (this.keys && this.state.round === 1 && this.state.phase <= PHASE.FIGHT) ? 100 : 44 + height / 2;
  }

  #versusCard(v) { // two halves that part when the round begins, or a strip for each of several
    if (this.brawl) { this.#brawlCard(v); return; }
    const k = this.curtain, gone = Math.max(0, k - 40) * 14;
    for (const i of [0, 1]) {
      const dx = i ? gone : -gone;
      for (let y = 0; y < 224; y++) { const cut = 192 + (112 - y) * 0.35, a = i ? cut + dx : 0, b = i ? W : cut + dx; if (b > a) v.rect(a, y, b - a, 1, (y >> 2) % 2 ? (i ? C.MAROON : C.NAVY) : (i ? C.INK : C.BLACK)); }
      v.sprite(this.cards[i][k > 10 ? 1 : 0], (i ? 292 : 92) + dx + (i ? 1 : -1) * Math.max(0, 8 - k) * 20, 196, i ? P2 : P1, { flip: i === 1 });
      say(v, this.names[i], (i ? 292 : 92) + dx, 204, i === this.match.slot ? C.YELLOW : C.WHITE);
      if (this.match.names?.[i]) say(v, this.data.characters[this.match.chars[i]].name, (i ? 292 : 92) + dx, 214, C.GREY);
    }
    if (k > 8 && k < 44) v.sprite(big('VS', k < 11 ? 80 : 52), W / 2, 104, GOLD);
  }

  #brawlCard(v) {
    const k = this.curtain, wide = W / this.n, gone = Math.max(0, k - 40) * 16;
    for (let i = 0; i < this.n; i++) {
      const x = i * wide, dy = (i % 2 ? 1 : -1) * (gone + Math.max(0, 8 - k) * 30), mine = i === this.match.slot;
      v.setClip(x, 0, x + wide, 224);
      for (let y = 0; y < 224; y += 4) { v.rect(x, y + dy, wide, 4, y & 4 ? (i % 2 ? C.MAROON : C.NAVY) : C.INK); }
      v.sprite(this.cards[i][k > 10 ? 1 : 0], x + wide / 2, 180 + dy, SEAT_BANK[i], { flip: i >= this.n / 2 });
      v.rect(x, 180 + dy, wide, 44, C.INK); v.rect(x, 180 + dy, wide, 3, SEAT_COLOR[i]);
      v.setClip();
      say(v, fit(this.names[i], wide - 6), x + wide / 2, 188 + dy, SEAT_COLOR[i]);
      say(v, this.data.characters[this.match.chars[i]].name, x + wide / 2, 199 + dy, C.GREY);
      if (mine) say(v, 'YOU', x + wide / 2, 211 + dy, C.YELLOW);
    }
    if (k > 8 && k < 44) { v.sprite(big('BRAWL!', k < 11 ? 64 : 44), W / 2, 34, GOLD); if (k > 14) say(v, 'THE LAST ONE STANDING WINS', W / 2, 62, C.WHITE); }
  }

  // drawBoxes shows the data's hit and hurt boxes in practice mode.
  #drawBoxes(v, s, cam) {
    for (const p of s.p) {
      const c = this.data.characters[p.char], m = p.action === ACT.MOVE ? c.moves.find((q) => MOVE_IDS.indexOf(q.id) === p.move) : null, f = m?.frames.find((q) => p.actionFrame >= q.from && p.actionFrame <= q.to);
      const hurt = f ? f.hurt : p.action === ACT.KNOCKDOWN ? c.down_hurt : p.y > 0 || p.vy > 0 ? c.air_hurt : p.crouching ? c.crouch_hurt : c.stand_hurt;
      for (const [set, color] of [[hurt, C.CYAN], [f?.hit ?? [], C.RED]]) for (const [x, y, w, h] of set) {
        const X = Math.round((p.x / SUB + (p.facing > 0 ? x : -x - w)) * ZOOM - cam), Y = GROUND - Math.round((p.y / SUB + y + h) * ZOOM), wide = Math.round(w * ZOOM), high = Math.round(h * ZOOM);
        v.rect(X, Y, wide, 1, color); v.rect(X, Y + high - 1, wide, 1, color); v.rect(X, Y, 1, high, color); v.rect(X + wide - 1, Y, 1, high, color);
      }
    }
  }
}
