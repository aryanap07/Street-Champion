// From simulation state to sprite. Poses follow the state's own counters, so what is drawn is the
// frame the rules are on. 'name~' is a pose without its smear, 'a>b' the pose halfway between two.
import * as vera from './art/vera.js';
import * as magnus from './art/magnus.js';
import * as adrian from './art/adrian.js';
import * as lola from './art/lola.js';
import * as lucien from './art/lucien.js';
import * as tess from './art/tess.js';
import * as eden from './art/eden.js';
import * as noor from './art/noor.js';
import { bakePose, blendPose } from './art/rig.js';
import { PHASES, badge, portrait, thumb } from './art/portraits.js';
import { ACT, MOVE, PHASE, SUB } from './sim.js';

// The paints are mixed bright; under the lamps of a street they are calmer: closer to their own grey.
const calm = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), y = r * 0.35 + g * 0.5 + b * 0.15; return `#${[r, g, b].map((c) => Math.round(y + (c - y) * 0.8).toString(16).padStart(2, '0')).join('')}`; };
export const FIGHTERS = [vera, magnus, adrian, lola, lucien, tess, noor, eden].map((f) => ({ ...f, PALETTES: f.PALETTES.map((p) => p.map(calm)) }));

const COMMON = {
  [MOVE.LP]: { s: ['lp0'], a: ['lp1', 'lp1~'], r: ['lp1~', 'lp2', 'lp2>stance'] },
  [MOVE.LK]: { s: ['lk0>stance', 'lk0'], a: ['lk1', 'lk1~'], r: ['lk1~', 'lk2', 'lk2>stance'] },
  [MOVE.HK]: { s: ['hk0', 'hk0>hk1', 'hk1'], a: ['hk2', 'hk2~'], r: ['hk2~', 'hk3', 'hk4', 'hk4>stance'] },
  [MOVE.THROW]: { s: ['th0'], a: ['th1'], r: ['th1', 'th1', 'th0', 'th0>stance'] },
};
const PUNCH = { ...COMMON, [MOVE.HP]: { s: ['hp0', 'hp0', 'hp1'], a: ['hp2', 'hp2~'], r: ['hp2~', 'hp3', 'hp4', 'hp4>stance'] } };
const SMASH = { ...COMMON, [MOVE.HP]: { s: ['hp0', 'hp1', 'hp1', 'hp2'], a: ['hp3', 'hp3~', 'hp4'], r: ['hp4', 'hp4', 'hp5', 'hp5>stance'] } }; // Magnus brings both fists down
const MOVES = FIGHTERS.map((f) => (f.POSES === magnus.POSES ? SMASH : PUNCH));
const AIR = {
  [MOVE.LK]: { s: ['ahk0'], a: ['alk'], r: ['alk', 'alk', 'fall'] },
  [MOVE.HK]: { s: ['ahk0'], a: ['ahk', 'ahk~'], r: ['ahk~', 'ahk0', 'fall'] },
};
const TOSS = ['toss', 'toss', 'toss>stance', 'stance'];

// poseNames lists every sprite a fighter can need, for baking ahead of time.
export function poseNames(char) {
  const names = new Set(Object.keys(FIGHTERS[char].POSES));
  for (const m of [...Object.values(MOVES[char]), ...Object.values(AIR), { s: TOSS, a: [], r: [] }]) for (const n of [...m.s, ...m.a, ...m.r]) names.add(n);
  for (const n of ['hurt2>stance', 'gut>stance', 'crouch>stance', 'kneel>crouch']) names.add(n);
  for (const [n] of [...FIGHTERS[char].FIDGET, ...FIGHTERS[char].WIN]) names.add(n);
  return [...names];
}
const sprites = FIGHTERS.map(() => new Map());
// bakeAhead draws every pose in a worker, a few a second and those of the first fighters first, so
// that nothing has to be drawn in the middle of a fight. Without a worker, sprite draws on demand.
let worker = null;
export function bakeAhead() {
  try { worker = new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' }); } catch { return; }
  worker.onmessage = ({ data }) => {
    if (data === null) { worker.terminate(); worker = null; } else if (data.mood) { const k = `${data.char}${data.mood}`; if (!cards.has(k)) cards.set(k, data.img); } else if (data.face) faces[data.char].set(data.face, data.img); else if (!sprites[data.char].has(data.name)) sprites[data.char].set(data.name, data.img);
  };
  worker.onerror = () => { worker = null; };
}
// bakeFirst moves these fighters to the front, because they are about to fight.
export function bakeFirst(chars) { worker?.postMessage(chars); }
const cards = new Map(), faces = FIGHTERS.map(() => new Map());
// card is a portrait: 'set', 'charm', 'fury', 'win' or 'lose'.
export function card(char, mood = 'set') {
  const k = `${char}${mood}`;
  if (!cards.has(k)) cards.set(k, portrait(char, mood));
  return cards.get(k);
}
// face is a small head: calm, or glad when it is chosen.
export function face(char, mood = 'set') {
  const k = `${char}${mood} small`;
  if (!cards.has(k)) cards.set(k, thumb(char, mood));
  return cards.get(k);
}
// still is a picture that the menus need: the portrait, or a small head.
export const STILLS = ['set', 'set small', 'win small'];
export const still = (char, kind) => (kind.endsWith(' small') ? face(char, kind.slice(0, -6)) : card(char, kind));
// mugshot is the head next to a health bar, in the mood of the moment. Whoever grins
// on the poster keeps a straight face in a fight.
const SOBER = { 1: 'charm', 4: 'fury', 5: 'calm' };
export function mugshot(char, mood = 'set') {
  const k = `${char}${mood} badge`;
  if (!cards.has(k)) cards.set(k, badge(char, (mood === 'set' && SOBER[char]) || mood));
  return cards.get(k);
}
// living is the portrait at tick t: the hair moves in the wind, and every few seconds the eyes
// close for a moment. Until the worker has drawn all of that, it stands still.
export function living(char, t) {
  const all = faces[char], step = Math.floor(t / 9), phase = step % PHASES;
  if (all.size < PHASES || !phase) return (!phase && step % (PHASES * 3) === PHASES && t % 9 < 7 && all.get('blink')) || card(char);
  return all.get(phase);
}
export function sprite(char, name) {
  const cache = sprites[char];
  if (!cache.has(name)) {
    const { draw, POSES } = FIGHTERS[char];
    let pose;
    if (name.endsWith('~')) { pose = { ...POSES[name.slice(0, -1)] }; delete pose.swoosh; }
    else if (name.includes('>')) { const [a, b] = name.split('>'); pose = blendPose(POSES[a], POSES[b], 0.5); delete pose.swoosh; }
    else pose = POSES[name];
    if (!pose) throw new Error(`no pose ${name}`);
    cache.set(name, bakePose(draw, pose));
  }
  return cache.get(name);
}

const pick = (list, t, n) => list[Math.min(list.length - 1, Math.max(0, Math.floor((t / n) * list.length)))];
const loop = (name, n, i) => `${name}${((Math.floor(i) % n) + n) % n}`;

const along = (list, t) => { let k = t % list.reduce((n, [, d]) => n + d, 0); for (const [name, d] of list) { if (k < d) return name; k -= d; } return list[0][0]; };
// waiting is a fighter who has been standing for t ticks: breathing, and now and then a habit of
// their own. off shifts the breath, so that two of them do not breathe as one.
const PATIENCE = 260;
export function waiting(char, t, off = 0) {
  const { FIDGET, TEMPO } = FIGHTERS[char], long = FIDGET.reduce((n, [, d]) => n + d, 0), k = t % (PATIENCE + long);
  return k < PATIENCE ? loop('idle', 8, (t + off) / TEMPO) : along(FIDGET, k - PATIENCE);
}
export const celebrating = (char, t) => along(FIGHTERS[char].WIN, t);

// poseFor returns {name, dy, dx}: the sprite and a cosmetic offset in pixels, up and forward.
// moves is the fighter's move data; mem remembers how the current reaction began.
export function poseFor(state, i, moves, mem, t) {
  const p = state.p[i], char = p.char, out = (name, dy = 0, dx = 0) => ({ name, dy, dx });
  const airborne = p.y > 0 || p.vy > 0;
  if (state.phase === PHASE.INTRO && state.round === 1) {
    const k = 60 - state.phaseTimer;
    if (k < 34) return out('intro0');
    if (k < 46) return out('intro1');
  }
  if (state.phase >= PHASE.ROUND_END) return ending(state, i, mem, out, t);

  switch (p.action) {
    case ACT.WALK: return out(loop('walk', 8, (p.x / SUB / 5) * p.facing));
    case ACT.CROUCH: return out(mem.age < 3 ? 'crouch>stance' : 'crouch');
    case ACT.BLOCK: return out(p.crouching ? 'blockLow' : 'block');
    case ACT.AIR: return out(p.vy > 700 ? 'rise' : p.vy > -700 ? 'peak' : 'fall');
    case ACT.LANDING: return out('land');
    case ACT.MOVE: {
      const m = moves[p.move], f = p.actionFrame, set = airborne ? AIR[p.move] : MOVES[char][p.move];
      if (f < m.startup) return out(pick(set.s, f, m.startup));
      if (f < m.startup + m.active) return out(pick(set.a, f - m.startup, m.active));
      const g = f - m.startup - m.active;
      if (p.move === MOVE.THROW && p.contact) return out(pick(TOSS, g, m.recovery));
      return out(pick(set.r, g, m.recovery));
    }
    case ACT.HITSTUN:
      if (airborne) return out('tumble');
      if (mem.hurt === 'gut') return out(p.stun > 5 ? 'gut' : 'gut>stance');
      return out(mem.age < 5 ? 'hurt' : p.stun > 5 ? 'hurt2' : 'hurt2>stance');
    case ACT.BLOCKSTUN: return out(p.crouching ? 'blockLow' : p.stun > 5 ? 'blocked' : 'block');
    case ACT.KNOCKDOWN: {
      // A thrown fighter is drawn in an arc; the rules only slide them along the ground.
      const n = 16, a = mem.age;
      if (mem.thrown && a < n) return out('tumble', 46 * Math.sin((a / n) * Math.PI) * (1 - a / n / 3) + 10 * (1 - a / n));
      if (p.stun > 14) return out('down', mem.age < 5 && !mem.thrown ? 4 - mem.age : 0);
      return out(p.stun > 7 ? 'kneel' : 'kneel>crouch');
    }
    case ACT.THROW_HOLD: return out('hold');
    case ACT.GRABBED: return out('grabbed', 5 + Math.min(4, p.actionFrame));
    case ACT.THROW_TECH: return out(p.stun > 6 ? 'blocked' : 'crouch>stance');
  }
  return out(waiting(char, mem.age, i * 11 + (t - mem.age)));
}

// The state stands still once a round is over; the fall and the victory pose are only shown.
function ending(state, i, mem, out, now) {
  const p = state.p[i], t = state.phase === PHASE.MATCH_END ? 120 : 120 - state.phaseTimer, won = (state.roundResult >> i) & 1, draw = state.roundResult & (state.roundResult - 1);
  const fall = Math.max(0, p.y / SUB + (p.vy / SUB) * t - 0.24 * t * t), y = fall - p.y / SUB;
  if (p.health <= 0) {
    if (state.p.length > 2 && mem.last === 'down') return out('down'); // has been lying there
    if (t < 26) return out('tumble', y + 34 * Math.sin(Math.min(1, t / 26) * Math.PI) , -Math.min(26, t) * 1.5);
    return out('down', t < 34 ? y + 7 * Math.sin(((t - 26) / 8) * Math.PI) : y, -39);
  }
  if (draw || !won) return out(t < 24 ? mem.last ?? 'stance' : 'kneel', y);
  if (fall > 0) return out('fall', y);
  if (t < 20) return out(mem.last ?? 'stance', y);
  return out(t < 46 ? 'stance' : t < 60 ? 'win0' : celebrating(p.char, state.phase === PHASE.MATCH_END ? now : t - 60), y);
}
