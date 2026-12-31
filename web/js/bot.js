// The computer opponent for offline play. It reads the same state a player sees.
import { ACT, BTN, MOVE, PHASE, SUB } from './sim.js';

const NONE = { buttons: 0, move: 0 };

// How each fighter is played, in the order of ROSTER. reach is how far apart the two may stand for
// a move to connect, before the other's half width is added; it follows the hit boxes in data/ and
// follow the cancels (a test compares both). taste weighs the choice of moves and punish lists the
// answers to an opening, best first: all fight with their hands first, kicks are for variety. haste
// stretches the pauses between actions, by level, which evens the fighters out: Magnus is slow and
// short in reach, so on the higher levels he pauses less and throws more, while Vera and Noor pause
// longer. The numbers come from playing all against all; a test holds them to it.
const { LP, LK, HP, HK, THROW } = MOVE;
const reach = (lp, lk, hp, hk, th) => ({ [LP]: lp, [LK]: lk, [HP]: hp, [HK]: hk, [THROW]: th });
const taste = (lp, lk, hp, hk) => ({ [LP]: lp, [LK]: lk, [HP]: hp, [HK]: hk });
// pace is when each move strikes, when it stops striking, and when it is over.
const pace = (lp, lk, hp, hk, th) => ({ [LP]: lp, [LK]: lk, [HP]: hp, [HK]: hk, [THROW]: th });
const STYLE = [
  { half: 15, haste: [1.05, 1.23, 1.52, 1.98], advance: 0.6, reach: reach(50, 56, 72, 68, 36),
    pace: pace([4, 7, 16], [5, 8, 18], [9, 13, 31], [12, 17, 37], [3, 5, 27]), walk: 2.7, taste: taste(6, 2, 2, 1), punish: [HP, LP], long: HP, follow: { [LP]: [HP], [LK]: [HP] }, eager: 0.6, throws: [2, 2, 2, 2], guard: 3 },
  { half: 21, haste: [1.04, 0.88, 0.4, 0.25], advance: 0.8, reach: reach(50, 52, 60, 62, 48),
    pace: pace([5, 8, 17], [6, 9, 20], [14, 18, 38], [11, 17, 39], [3, 6, 30]), walk: 2.0, taste: taste(13, 1, 6, 1), punish: [LP, HP, THROW], long: HK, follow: { [LP]: [HK] }, eager: 0.5, throws: [1.2, 2, 6, 8], guard: 2, bold: true, over: true },
  { half: 15, haste: [0.91, 0.99, 1.09, 1.41], advance: 0.75, reach: reach(50, 56, 59, 60, 36),
    pace: pace([4, 7, 15], [5, 8, 18], [8, 12, 30], [12, 17, 37], [3, 5, 27]), walk: 3.0, taste: taste(8, 2, 3, 1), punish: [HP, LP], long: HP, follow: { [LP]: [HP, LK], [LK]: [HP] }, eager: 0.6, throws: [2, 2, 2, 2], guard: 2 },
  { half: 15, haste: [0.98, 1.07, 1.2, 1.57], advance: 0.6, reach: reach(53, 61, 60, 58, 37),
    pace: pace([4, 7, 16], [6, 9, 21], [10, 14, 32], [11, 17, 38], [3, 5, 27]), walk: 2.8, taste: taste(6, 2, 3, 2), punish: [HP, LP], long: HP, follow: { [LP]: [HK], [LK]: [HP] }, eager: 0.6, throws: [2, 2, 2, 2], guard: 3 },
  { half: 16, haste: [1.03, 1.12, 1.22, 1.69], advance: 0.65, reach: reach(50, 55, 45, 63, 38),
    pace: pace([4, 7, 17], [6, 9, 20], [8, 13, 37], [11, 16, 37], [3, 6, 29]), walk: 2.5, taste: taste(12, 0.6, 5, 0.5), punish: [HP, LP, HK], long: HK, follow: { [LP]: [HP, HK] }, eager: 0.55, throws: [2, 2, 2, 2], guard: 3 },
  { half: 14, haste: [0.99, 0.91, 0.85, 0.63], advance: 0.75, reach: reach(49, 65, 61, 60, 36),
    pace: pace([4, 7, 16], [7, 11, 26], [9, 13, 31], [11, 16, 36], [3, 5, 27]), walk: 2.9, taste: taste(7, 2, 3, 1), punish: [HP, LP], long: HP, follow: { [LP]: [HK, LK] }, eager: 0.55, throws: [2, 2, 2, 2], guard: 2 },
  { half: 15, haste: [0.97, 1.13, 1.28, 1.69], advance: 0.5, reach: reach(57, 60, 63, 62, 36),
    pace: pace([5, 8, 17], [6, 9, 21], [10, 14, 33], [12, 17, 38], [3, 5, 27]), walk: 2.4, taste: taste(7, 2, 4, 1), punish: [HP, LP], long: HP, follow: { [LP]: [HP], [LK]: [HK] }, eager: 0.6, throws: [2, 2, 2, 2], guard: 4 },
  { half: 16, haste: [1.03, 0.95, 0.96, 1.08], advance: 0.6, reach: reach(50, 58, 60, 62, 39),
    pace: pace([4, 7, 17], [6, 9, 21], [10, 14, 34], [11, 16, 37], [3, 6, 29]), walk: 2.6, taste: taste(8, 1.5, 4, 1), punish: [HP, LP, HK], long: HP, follow: { [LP]: [HP, LK] }, eager: 0.55, throws: [2.4, 2.4, 2.4, 2.4], guard: 4 },
];
export const REACH = STYLE.map((s) => s.reach), FOLLOW = STYLE.map((s) => s.follow), PACE = STYLE.map((s) => s.pace);

// level is 0 (sleepy) to 3 (hard). random returns 0..1.
export function createBot(level = 1, random = Math.random) {
  let until = 0, plan = NONE, press = 0, reactAt = 0, threat = false, open = false, punishAt = 0, follow = 0, chosen = 99, was = 0, brace = false, counter = false, wary = 0, busy = 0, seen = 0, leap = false, same = 0, since = 99, wiseUntil = 0, mine = 0, theirs = 0;
  const worth = [0, 0, 0]; // what stepping in, waiting and leaping over a low kick have brought against a repeated attack
  const wait = [26, 16, 11, 8][level], react = [24, 15, 10, 7][level], guard = [0.15, 0.4, 0.72, 0.8][level], punish = [0, 0.2, 0.6, 0.7][level];
  const learn = [0, 0.18, 0.28, 0.4][level], answer = [0, 0.5, 0.7, 0.9][level], notice = [0, 0.1, 0.7, 0.9][level];
  const attack = (move) => { plan = { buttons: 0, move }; press = 5; };
  let target = -1;
  // In a brawl the nearest rival is the one to fight, until another is clearly nearer.
  const pick = (s, slot) => {
    const far = (k) => Math.abs(s.p[k].x - s.p[slot].x) / SUB - (k === target ? 30 : 0);
    target = s.p.map((_, k) => k).filter((k) => k !== slot && s.p[k].health > 0).sort((a, b) => far(a) - far(b))[0] ?? target;
    return target;
  };
  const brain = (s, slot) => {
    if (s.phase !== PHASE.FIGHT) { until = s.frame; return NONE; }
    const me = s.p[slot], foe = s.p[s.p.length === 2 ? 1 - slot : pick(s, slot)], style = STYLE[me.char];
    const weight = (m) => (m === MOVE.THROW ? style.throws[level] : style.taste[m]);
    const right = foe.x >= me.x, toward = right ? BTN.RIGHT : BTN.LEFT, away = right ? BTN.LEFT : BTN.RIGHT;
    const gap = Math.abs(foe.x - me.x) / SUB, room = gap - STYLE[foe.char].half + 3; // 3 to spare
    const pause = () => s.frame + Math.floor((wait + random() * wait) * style.haste[level]);

    busy += ((foe.action === ACT.MOVE ? 1 : 0) - busy) / 90; // the share of time the other swings
    if (foe.action === ACT.MOVE) {
      if (foe.actionFrame < since) same = foe.move === seen ? same + 1 : 1; // a new one
      seen = foe.move; since = foe.actionFrame;
    } else since = 99;
    const low = !STYLE[foe.char].over || seen === MOVE.LK ? BTN.DOWN : 0; // only Magnus's heavy punch must be guarded standing

    // How long until their next blow can land, if they go on with the last one.
    const swing = foe.action === ACT.MOVE, [hits, spent, over] = STYLE[foe.char].pace[seen || LP];
    const time = !swing ? hits : foe.contact !== 0 || foe.actionFrame >= spent ? over - foe.actionFrame + hits : hits - foe.actionFrame;

    const way = seen === LK && worth[2] > Math.max(worth[0], worth[1]) ? 2 : worth[1] > worth[0] ? 1 : 0, patient = way > 0;
    if (s.frame < wiseUntil) worth[way] += Math.max(0, theirs - foe.health) - Math.max(0, mine - me.health) - 0.3; // a standoff counts against it too
    mine = me.health; theirs = foe.health;

    // See an attack coming, a reaction time later.
    const danger = foe.action === ACT.MOVE && gap < 105 && foe.contact === 0;
    if (danger && !threat) reactAt = s.frame + react;
    threat = danger;
    if (danger && s.frame === reactAt && random() < guard) {
      until = s.frame + 22; press = 0;
      plan = { buttons: BTN.BLOCK | (foe.move === MOVE.LK && foe.y === 0 ? BTN.DOWN : 0), move: 0 };
    }
    // A blocked or missed heavy attack leaves its owner open for a moment.
    const opening = foe.action === ACT.MOVE && foe.actionFrame > 16 && foe.contact !== 1;
    if (opening && !open) punishAt = s.frame + Math.floor(react / 2);
    open = opening;
    if (opening && s.frame === punishAt && random() < punish) {
      const best = style.punish.find((m) => style.reach[m] >= room);
      if (best) { until = pause() + 6; attack(best); }
    }
    // Being hit teaches caution: the more often in a row, the likelier it guards on recovering, and
    // hits back between two blows once it has blocked one. Else one repeated button would win.
    if (me.action !== was) {
      if (me.action === ACT.HITSTUN) { wary = Math.min(1, wary + learn); brace = random() < wary; }
      if (me.action === ACT.BLOCKSTUN) counter = random() < answer;
      if (me.action === ACT.MOVE && me.contact === 0) wary = Math.max(0, wary - learn / 4);
      was = me.action;
    }
    if (me.action === ACT.HITSTUN && brace && gap < 120) {
      until = s.frame + 14; press = 0;
      plan = { buttons: BTN.BLOCK | low, move: 0 };
    }
    if (me.action === ACT.BLOCKSTUN && counter && me.stun <= 3) {
      const best = style.reach[MOVE.LP] >= room ? MOVE.LP : style.reach[style.long] + 14 >= room && style.pace[style.long][0] + me.stun + 1 < time ? style.long : 0;
      counter = false;
      if (best) { until = s.frame + 16; attack(best); }
    }
    if (me.action === ACT.GRABBED && me.actionFrame === 5 && random() < guard * 0.6) return { buttons: 0, move: MOVE.THROW };
    if (leap && me.action === ACT.AIR) {
      plan = NONE; until = s.frame + 2;
      if (me.vy < 0 && gap < 85) { leap = false; attack(MOVE.HK); until = s.frame + 12; }
    }
    if (s.frame >= until) {
      until = pause();
      press = 0;
      const r = random(), can = Object.keys(style.reach).map(Number).filter((m) => style.reach[m] >= room);
      const again = busy > 0.6 || same > 6;
      if ((again || s.frame < wiseUntil) && gap < 150 && seen && seen !== THROW && (s.frame < wiseUntil || random() < notice)) {
        // Someone who repeats one attack, or swings all the time, has a rhythm. Count the frames:
        // strike if the blow lands before their next one can, else step in while it cannot come,
        // or wait at the edge of its reach for it to miss, or leap in over a low kick: whichever has done best.
        if (s.frame >= wiseUntil || (again && level > 1)) wiseUntil = s.frame + 120;
        const far = STYLE[foe.char].reach[seen] + style.half + 4;
        const best = [HP, HK, LK, LP, THROW].find((m) => Math.max(0, room - style.reach[m]) / style.walk + style.pace[m][0] + 1 < time);
        plan = { buttons: 0, move: 0 }; until = s.frame + 1;
        if (best && style.reach[best] >= room) { attack(best); until = s.frame + 12; }
        else if (best) plan = { buttons: toward, move: 0 };
        else if (way === 2 && swing && foe.actionFrame < 5 && gap > 50 && gap < 115) { leap = true; plan = { buttons: toward | BTN.UP, move: 0 }; until = s.frame + 3; }
        else if (gap > far + (patient ? (swing ? 2 : 10) : 30) || (time > 5 && !(patient && gap >= far))) plan = { buttons: toward, move: 0 };
        else if (gap < far) plan = { buttons: BTN.BLOCK | low, move: 0 };
      } else if (!can.length) {
        plan = gap > 120 ? { buttons: r < 0.12 ? toward | BTN.UP : r < 0.88 ? toward : 0, move: 0 }
          : { buttons: r < style.advance ? toward : r < style.advance + 0.1 ? toward | BTN.UP : random() < 0.5 ? away : BTN.BLOCK, move: 0 };
      } else {
        let pick = r * (can.reduce((n, m) => n + weight(m), 0) + style.guard);
        const move = can.find((m) => (pick -= weight(m)) < 0);
        if (move) attack(move);
        else plan = { buttons: random() < 0.6 ? BTN.BLOCK : style.bold ? toward : away, move: 0 };
      }
    }
    // Follow a light hit with the cancel its data allows, if it still reaches.
    if (me.action === ACT.MOVE && me.contact === 1 && level > 0 && me.actionFrame < 9) {
      if (me.move === MOVE.LP) {
        if (me.actionFrame < chosen) { // a new jab
          follow = random() < style.eager ? style.follow[LP][0] : 0;
          if (follow && style.follow[LP].length > 1 && random() < 0.35) [, follow] = style.follow[LP];
        }
        chosen = me.actionFrame;
        if (follow && style.reach[follow] >= room + 10) return { buttons: 0, move: follow };
        if (style.reach[MOVE.LP] >= room) { until = s.frame + 18; attack(MOVE.LP); press = 14; } // jab again
      }
      if (me.move === MOVE.LK && style.follow[LK] && style.reach[style.follow[LK][0]] >= room + 10) return { buttons: 0, move: style.follow[LK][0] };
    }
    if (plan.move) {
      if (press > 0) { press--; return plan; }
      return NONE;
    }
    return plan;
  };
  return (s, slot) => {
    const out = brain(s, slot);
    if (s.p.length === 2 || s.phase !== PHASE.FIGHT || out.buttons & (BTN.LEFT | BTN.RIGHT)) return out;
    // Among several rivals a fighter does not turn to the right one by itself.
    const right = s.p[target].x >= s.p[slot].x;
    return right === s.p[slot].facing > 0 ? out : { ...out, buttons: out.buttons | (right ? BTN.RIGHT : BTN.LEFT) };
  };
}
