// From simulation state to sprite. Poses follow the state's own counters, so what is drawn is the
// frame the rules are on. 'name~' is a pose without its smear, 'a>b' the pose halfway between two.
import * as ossa from './art/ossa.js';
import * as brug from './art/brug.js';
import { bakePose, blendPose } from './art/rig.js';
import { ACT, MOVE, PHASE, SUB } from './sim.js';

export const FIGHTERS = [ossa, brug];

const COMMON = {
  [MOVE.LP]: { s: ['lp0'], a: ['lp1', 'lp1~'], r: ['lp1~', 'lp2', 'lp2>stance'] },
  [MOVE.LK]: { s: ['lk0>stance', 'lk0'], a: ['lk1', 'lk1~'], r: ['lk1~', 'lk2', 'lk2>stance'] },
  [MOVE.HK]: { s: ['hk0', 'hk0>hk1', 'hk1'], a: ['hk2', 'hk2~'], r: ['hk2~', 'hk3', 'hk4', 'hk4>stance'] },
  [MOVE.THROW]: { s: ['th0'], a: ['th1'], r: ['th1', 'th1', 'th0', 'th0>stance'] },
};
const MOVES = [
  { ...COMMON, [MOVE.HP]: { s: ['hp0', 'hp0', 'hp1'], a: ['hp2', 'hp2~'], r: ['hp2~', 'hp3', 'hp4', 'hp4>stance'] } },
  { ...COMMON, [MOVE.HP]: { s: ['hp0', 'hp1', 'hp1', 'hp2'], a: ['hp3', 'hp3~', 'hp4'], r: ['hp4', 'hp4', 'hp5', 'hp5>stance'] } },
];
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
  return [...names];
}
const sprites = [new Map(), new Map()];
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
  if (state.phase >= PHASE.ROUND_END) return ending(state, i, mem, out);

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
  return out(loop('idle', 6, t / 7 + i * 2));
}

// The state stands still once a round is over; the fall and the victory pose are only shown.
function ending(state, i, mem, out) {
  const p = state.p[i], t = state.phase === PHASE.MATCH_END ? 120 : 120 - state.phaseTimer, won = (state.roundResult >> i) & 1;
  const fall = Math.max(0, p.y / SUB + (p.vy / SUB) * t - 0.24 * t * t), y = fall - p.y / SUB;
  if (p.health <= 0) {
    if (t < 26) return out('tumble', y + 34 * Math.sin(Math.min(1, t / 26) * Math.PI) , -Math.min(26, t) * 1.5);
    return out('down', t < 34 ? y + 7 * Math.sin(((t - 26) / 8) * Math.PI) : y, -39);
  }
  if (state.roundResult === 3 || !won) return out(t < 24 ? mem.last ?? 'stance' : 'kneel', y);
  if (fall > 0) return out('fall', y);
  if (t < 20) return out(mem.last ?? 'stance', y);
  return out(t < 46 ? 'stance' : t < 62 ? 'win0' : 'win1', y);
}
