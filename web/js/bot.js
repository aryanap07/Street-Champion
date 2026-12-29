// The computer opponent for offline play. It reads the same state a player sees.
import { ACT, BTN, MOVE, PHASE, SUB } from './sim.js';

const NONE = { buttons: 0, move: 0 };

// How each fighter is played, by character. reach is how far apart the two may stand for a move to
// connect, before the other's half width is added; it follows the hit boxes in data/ (a test
// compares them). taste weighs the choice of moves and punish lists the answers to an opening, best
// first: both fight with their hands, kicks are for variety. haste stretches the pauses between
// actions, by level. Brug is slower and shorter in reach, so on the higher levels he pauses less
// and throws more, and Ossa pauses longer.
const STYLE = [
  { half: 15, haste: [1, 1.12, 1.3, 1.6], advance: 0.6, reach: { [MOVE.LP]: 50, [MOVE.LK]: 56, [MOVE.HP]: 72, [MOVE.HK]: 68, [MOVE.THROW]: 36 },
    taste: { [MOVE.LP]: 6, [MOVE.LK]: 2, [MOVE.HP]: 2, [MOVE.HK]: 1 }, punish: [MOVE.HP, MOVE.LP], long: MOVE.HP, throws: [2, 2, 2, 2], guard: 3 },
  { half: 21, haste: [1, 0.85, 0.5, 0.4], advance: 0.8, reach: { [MOVE.LP]: 50, [MOVE.LK]: 52, [MOVE.HP]: 60, [MOVE.HK]: 62, [MOVE.THROW]: 48 },
    taste: { [MOVE.LP]: 8, [MOVE.LK]: 1, [MOVE.HP]: 4, [MOVE.HK]: 1 }, punish: [MOVE.LP, MOVE.HP, MOVE.THROW], long: MOVE.HK, throws: [1.2, 2, 6, 9], guard: 2 },
];
export const REACH = STYLE.map((s) => s.reach);

// level is 0 (sleepy) to 3 (hard). random returns 0..1.
export function createBot(level = 1, random = Math.random) {
  let until = 0, plan = NONE, press = 0, reactAt = 0, threat = false, open = false, punishAt = 0, follow = 0, chosen = 99, was = 0, brace = false, counter = false, wary = 0, busy = 0, seen = 0, leap = false;
  const wait = [26, 16, 11, 8][level], react = [24, 15, 10, 7][level], guard = [0.15, 0.4, 0.72, 0.8][level], punish = [0, 0.2, 0.6, 0.7][level];
  const learn = [0, 0.18, 0.28, 0.4][level], answer = [0, 0.5, 0.7, 0.9][level];
  const attack = (move) => { plan = { buttons: 0, move }; press = 5; };
  return (s, slot) => {
    if (s.phase !== PHASE.FIGHT) { until = s.frame; return NONE; }
    const me = s.p[slot], foe = s.p[1 - slot], style = STYLE[me.char];
    const weight = (m) => (m === MOVE.THROW ? style.throws[level] : style.taste[m]);
    const right = foe.x >= me.x, toward = right ? BTN.RIGHT : BTN.LEFT, away = right ? BTN.LEFT : BTN.RIGHT;
    const gap = Math.abs(foe.x - me.x) / SUB, room = gap - STYLE[foe.char].half + 3; // 3 to spare
    const pause = () => s.frame + Math.floor((wait + random() * wait) * style.haste[level]);

    busy += ((foe.action === ACT.MOVE ? 1 : 0) - busy) / 90; // the share of time the other swings
    if (foe.action === ACT.MOVE) seen = foe.move;
    const low = foe.char === 0 || seen === MOVE.LK ? BTN.DOWN : 0; // only Brug's heavy punch must be guarded standing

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
      const best = style.reach[MOVE.LP] >= room ? MOVE.LP : style.reach[style.long] + 14 >= room ? style.long : 0;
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
      if (busy > 0.55 && gap < 150 && random() < answer) {
        // Someone who swings all the time is not chased: let them come, meet them with the longest
        // move just before they are in reach, and guard when they are.
        const far = (STYLE[foe.char].reach[seen] ?? 0) + style.half, mine = style.reach[style.long] + STYLE[foe.char].half;
        if (far > mine + 4 && (seen === MOVE.HP || seen === MOVE.HK)) {
          // A heavy move that reaches further is jumped over, with a kick on the way down.
          if (gap < 125 && gap > 60 && foe.action === ACT.MOVE && foe.actionFrame < 12 && foe.y === 0) { leap = true; plan = { buttons: toward | BTN.UP, move: 0 }; until = s.frame + 3; }
          else { plan = { buttons: gap > 120 ? toward : gap < far + 4 ? BTN.BLOCK : 0, move: 0 }; until = s.frame + 2; }
        } else if (room <= style.reach[style.long] + 12 && room > style.reach[style.long] - 14) { attack(style.long); until = s.frame + 20; }
        else if (room <= style.reach[style.long]) { plan = { buttons: BTN.BLOCK | low, move: 0 }; until = s.frame + 12; }
        else { plan = { buttons: gap > 110 ? toward : 0, move: 0 }; until = s.frame + 3; }
      } else if (!can.length) {
        plan = gap > 120 ? { buttons: r < 0.12 ? toward | BTN.UP : r < 0.88 ? toward : 0, move: 0 }
          : { buttons: r < style.advance ? toward : r < style.advance + 0.1 ? toward | BTN.UP : random() < 0.5 ? away : BTN.BLOCK, move: 0 };
      } else {
        let pick = r * (can.reduce((n, m) => n + weight(m), 0) + style.guard);
        const move = can.find((m) => (pick -= weight(m)) < 0);
        if (move) attack(move);
        else plan = { buttons: random() < 0.6 ? BTN.BLOCK : me.char === 1 ? toward : away, move: 0 };
      }
    }
    // Follow a light hit with the cancel its data allows.
    if (me.action === ACT.MOVE && me.contact === 1 && level > 0 && me.actionFrame < 9) {
      if (me.move === MOVE.LP) {
        if (me.actionFrame < chosen) follow = random() < (me.char === 0 ? 0.6 : 0.5) ? 1 : 0; // a new jab
        chosen = me.actionFrame;
        if (follow) return { buttons: 0, move: me.char === 0 ? MOVE.HP : MOVE.HK };
        if (style.reach[MOVE.LP] >= room) { until = s.frame + 18; attack(MOVE.LP); press = 14; } // jab again
      }
      if (me.move === MOVE.LK && me.char === 0) return { buttons: 0, move: MOVE.HP };
    }
    if (plan.move) {
      if (press > 0) { press--; return plan; }
      return NONE;
    }
    return plan;
  };
}
