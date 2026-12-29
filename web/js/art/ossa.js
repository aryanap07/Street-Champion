// Ossa Vane, tide surveyor. An oilskin coat, a cream roll-neck, wrapped shins, a long pale braid,
// and the folding sounding pole: three banded lengths joined by brass hinges, with a lead tip.
import { angle, add, frame, joint, lerp, mixp, polar } from './rig.js';

// Palette layout, shared by all colour sets of this fighter. Entry 0 is transparent.
const INK = 1, COAT = [2, 3, 4, 5, 6], SKIN = [7, 8, 9, 10, 11], WOOL = [12, 13, 14, 15];
const PANTS = [17, 18, 19, 20], HAIR = [21, 22, 23, 24], RED = [25, 26, 27], BRASS = [28, 29, 30], WHITE = [21, 23, 24];
export const PALETTES = [
  ['#000000', '#100810', '#08303c', '#106068', '#209490', '#50c8b0', '#b0f0d8', '#401810', '#783820', '#b06838', '#d89858', '#f8d098', '#685848', '#a89078', '#e0d0a8', '#f8f8e0',
    '#000000', '#101030', '#202850', '#384880', '#6078b0', '#484860', '#8890a8', '#c8d0e0', '#f8f8f8', '#600818', '#c81828', '#f86850', '#684008', '#c89020', '#f8e070'],
  ['#000000', '#100810', '#401008', '#882818', '#c85020', '#f09030', '#f8d888', '#401810', '#783820', '#b06838', '#d89858', '#f8d098', '#304050', '#607888', '#a0b8c0', '#e0f0f0',
    '#000000', '#201018', '#402838', '#684858', '#907888', '#281818', '#583830', '#886050', '#f8f8e8', '#083068', '#1868c0', '#58b0f0', '#685008', '#b8a020', '#f8f070'],
];

const THIGH = 22, SHIN = 21, UPPER = 14, FORE = 13;

const STANCE = {
  hip: [-2, 41], sh: [1, 65], head: [0, 0], hL: [23, 60], hR: [-4, 45], fL: [15, 0, 0], fR: [-16, 0, 0],
  tw: 0.2, face: 'set', braid: [-15, -13], tail: [-9, 0], pole: { at: 'R', a: 29, back: 28, fore: 50, fold: [0, 0] },
};
const P = (o) => ({ ...STANCE, ...o });

function boot(g, foot, ankle, lead) {
  const [x, y, a = 0] = foot, f = frame([x, y], a);
  g.form(WOOL, [f(-5, 6), f(3, 6), f(6, 3.4), f(12, 2.4), f(12.5, 0), f(-5, 0)], { curve: false, bias: lead ? 0 : -0.15 });
  g.line(PANTS[0], [f(-5, 0.5), f(12, 0.5)]);
  g.line(PANTS[1], [f(4, 5), f(6, 2)]);
}

// A knee may touch the ground but not sink into it.
function kneeAt(hip, ankle, bend) {
  const k = joint(hip, ankle, THIGH, SHIN, bend);
  return k[1] < 7 && hip[1] > 15 ? [k[0], 7] : k;
}

function leg(plate, hip, foot, bend, lead) {
  const f = frame([foot[0], foot[1]], foot[2] ?? 0), ankle = f(-1, 5), knee = kneeAt(hip, ankle, bend), dark = lead ? 0 : -0.22;
  plate.group(INK, (g) => {
    g.limb(SKIN, mixp(knee, ankle, 0.1), ankle, [4.6, 5.4, 4.4, 3], dark);
    boot(g, foot, ankle, lead);
    // Wrappings around the shin.
    for (const t of [0.45, 0.62, 0.79]) {
      const c = mixp(knee, ankle, t), a = angle(knee, ankle);
      g.line(WOOL[lead ? 2 : 1], [polar(c, a + 78, 5.4), polar(c, a - 100, 5.4)], 0.8);
    }
  });
  plate.group(INK, (g) => {
    g.limb(PANTS, hip, knee, [8, 8.6, 6.4], dark);
    g.limb(PANTS, knee, mixp(knee, ankle, 0.3), [6.3, 6.6], dark);
    const n = angle(hip, knee);
    g.line(PANTS[0], [polar(knee, n + 100, 5), polar(knee, n + 40, 2)]);
    g.line(PANTS[0], [polar(mixp(hip, knee, 0.75), n - 90, 5), polar(mixp(hip, knee, 0.62), n - 90, 0)]);
  });
}

function sleeve(plate, sh, hand, bend, lead) {
  const elbow = joint(sh, hand, UPPER, FORE, bend), dark = lead ? 0 : -0.18, cuff = mixp(elbow, hand, 0.62);
  plate.group(INK, (g) => {
    g.limb(SKIN, cuff, hand, [3.2, 2.8], dark);
  });
  plate.group(INK, (g) => {
    g.limb(COAT, sh, elbow, [5.4, 5, 4.2], dark);
    g.limb(COAT, elbow, cuff, [4.2, 4.6, 4.8], dark);
    const n = angle(elbow, hand);
    g.line(COAT[0], [polar(elbow, n + 120, 4), polar(elbow, n + 200, 1)]);
    g.line(COAT[0], [polar(mixp(elbow, cuff, 0.72), n + 90, 6), polar(mixp(elbow, cuff, 0.72), n - 90, 6)]);
    g.line(COAT[1], [polar(mixp(sh, elbow, 0.55), n + 160, 4), polar(mixp(sh, elbow, 0.75), n + 200, 1)]);
  });
  return elbow;
}

function fist(plate, hand, a, lead) {
  const f = frame(hand, a);
  plate.group(INK, (g) => {
    g.form(SKIN, [f(-3.4, 2.6), f(2, 3.8), f(4.4, 1.6), f(4, -2.6), f(0, -3.8), f(-3.4, -2.2)], { bias: lead ? 0.08 : -0.12 });
    for (const y of [1.4, -0.6]) g.line(SKIN[1], [f(1, y), f(4.4, y)]);
  });
}

function head(plate, neck, tilt, face, braid) {
  const f = frame(neck, tilt);
  // The braid swings behind everything on the head.
  const root = f(-6, 13), tip = add(root, braid), mid = add(mixp(root, tip, 0.5), [-3 + braid[1] * 0.08, braid[0] * 0.22]);
  plate.group(INK, (g) => {
    const n = 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = mixp(mixp(root, mid, t), mixp(mid, tip, t), t);
      g.ball(HAIR, p, lerp(4, 2.2, t), i % 2 ? -0.1 : 0.1);
    }
    g.ball(RED, tip, 1.7);
  });
  plate.group(INK, (g) => { g.limb(SKIN, f(-1, -2), f(0, 6), [4, 3.8], -0.25); });
  plate.group(INK, (g) => {
    g.form(SKIN, [f(-5, 15), f(1, 17), f(6.2, 14), f(6.6, 9), f(6, 5), f(3, 1.6), f(-1, 2.6), f(-5, 7)], { round: 0.35, bias: 0.05 });
    // Brow, eye, nose, mouth.
    if (face === 'hurt') {
      g.line(INK, [f(2, 9.5), f(5.4, 10.6)]); g.line(INK, [f(2, 9.6), f(4.6, 8.8)]);
      g.form([INK, RED[0]], [f(2.4, 5.8), f(5.6, 6), f(5, 3.2), f(3, 3.4)], { flat: 1, bias: -1 });
    } else if (face === 'out') {
      g.line(INK, [f(2, 9.8), f(5, 9.4)]);
      g.line(SKIN[0], [f(3, 4.8), f(5.6, 4.8)]);
    } else {
      g.line(INK, [f(1.6, 11.6), f(5.6, 10.4)]);
      g.dab(HAIR[3], f(3.4, 9.2), 3, 1); g.dab(INK, f(4.4, 9.2), 1, 1);
      if (face === 'yell') g.form([INK, RED[0]], [f(2.8, 5.8), f(5.8, 6), f(5.2, 3), f(3.2, 3.2)], { flat: 1, bias: -1 });
      else if (face === 'smile') g.line(SKIN[0], [f(2.8, 5.4), f(4, 4.6), f(5.8, 5.4)]);
      else g.line(SKIN[0], [f(3.4, 4.8), f(5.8, 4.8)]);
    }
    g.dab(SKIN[4], f(6.4, 8), 1, 1); g.dab(SKIN[1], f(6, 6.6), 1, 1);
    g.line(SKIN[1], [f(-1.5, 6), f(0.5, 3.4)]);
  });
  // Swept-back hair with a survey tape tied round it.
  plate.group(INK, (g) => {
    g.form(HAIR, [f(6.6, 14.4), f(5, 18.4), f(-1, 20), f(-7, 17), f(-7.6, 11), f(-4.6, 7), f(-2.6, 8.6), f(-1.4, 12), f(3, 13.4)], { round: 0.8 });
    g.line(HAIR[0], [f(4, 15.4), f(-2, 16.4), f(-6, 13)]);
    g.line(HAIR[1], [f(3, 18), f(-3, 18.2), f(-7, 14)]);
    g.line(RED[1], [f(7, 14.6), f(2, 14), f(-3, 12.6), f(-8, 12)], 0.8);
  });
}

function torso(plate, p, shR, shL) {
  const { hip, sh, tail } = p, up = angle(hip, sh) - 90, t = frame(hip, up), len = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]);
  // Coat tails first: they hang behind the legs and lag behind the movement.
  const wR = lerp(9.5, 7, p.tw), wL = lerp(9, 6.5, p.tw);
  return {
    back() {
      plate.group(INK, (g) => {
        const e = [tail[0], tail[1]];
        g.form(COAT, [t(-wR + 1, 6), t(4, 4), add(t(1, -13), e), add(t(-6, -17), e), add(t(-13, -14), e)], { bias: -0.3, curve: false });
        g.line(COAT[0], [t(-3, 3), add(t(-5, -15), e)]);
      });
    },
    front() {
      plate.group(INK, (g) => {
        g.form(COAT, [t(-wR, 3), t(-wR - 0.4, 10), [shR[0] - 4.6, shR[1] - 2], [shR[0] - 1.6, shR[1] + 5], t(0, len + 6), [shL[0] + 1.4, shL[1] + 5], [shL[0] + 4.4, shL[1] - 2], t(wL + 0.4, 10), t(wL, 3), t(wL + 2, -6), t(3.4, -7), t(1.4, 1), t(-2, -7), t(-wR - 1.4, -8)], { curve: false, round: 0.45 });
        // The open front shows the roll-neck; belt and brass over it.
        g.form(WOOL, [t(-1.6, len + 5), t(6, len + 5), t(5.4, len - 6), t(3.4, 7), t(1, len - 8)], { curve: false, bias: 0.1 });
        g.line(COAT[0], [t(-2, len + 5), t(0.6, len - 8), t(3, 7)]);
        g.line(COAT[4], [t(-3, len + 4), t(-0.6, len - 7)]);
        g.line(COAT[0], [t(6.6, len + 4), t(5.8, len - 6), t(3.8, 7)]);
        g.line(COAT[0], [t(3.4, 6), t(2, 0)]);
        g.line(COAT[1], [t(-wR + 1, 12), t(-3, 9)]); g.line(COAT[1], [t(-wR + 1, 16), t(-5, 13)]);
        g.line(COAT[1], [t(wL, 13), t(5, 10)]);
        g.line(PANTS[0], [t(-wR - 1, 4.4), t(wL + 1, 4.4)], 1.3);
        g.line(PANTS[2], [t(-wR, 5), t(wL, 5)]);
        g.dab(BRASS[1], t(3, 4.4), 3, 3); g.dab(BRASS[2], t(3, 5), 1, 1);
      });
      plate.group(INK, (g) => { g.form(WOOL, [t(-3, len + 3), t(6, len + 3), t(5.6, len + 7.6), t(-2.6, len + 7.6)], { curve: false }); g.line(WOOL[1], [t(-2, len + 5), t(6, len + 5)]); });
    },
  };
}

function polePoints(p) {
  const { pole } = p;
  if (pole.pts) return pole.pts;
  // Three lengths from the rear end; fold bends the two hinges.
  const g = pole.at === 'L' ? p.hL : pole.at === 'R' ? p.hR : pole.at, total = pole.back + pole.fore, s = total / 3;
  const start = polar(g, pole.a + 180, pole.back), a1 = polar(start, pole.a, s), a2 = polar(a1, pole.a + pole.fold[0], s);
  return [start, a1, a2, polar(a2, pole.a + pole.fold[0] + pole.fold[1], s)];
}

function drawPole(plate, pts) {
  plate.group(INK, (g) => {
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), n = Math.max(2, Math.round(d / 6));
      for (let k = 0; k < n; k++) g.limb((k + i) % 2 ? WHITE : RED, mixp(pts[i], pts[i + 1], k / n), mixp(pts[i], pts[i + 1], (k + 1) / n), [1.45]);
    }
  });
  plate.group(INK, (g) => { for (const q of [pts[1], pts[2]]) g.ball(BRASS, q, 2.1); });
  const a = angle(pts[2], pts[3]);
  plate.group(INK, (g) => { g.limb([PANTS[1], HAIR[1], HAIR[3]], polar(pts[3], a + 180, 5), polar(pts[3], a, 0), [2.4, 2.9, 1.2]); });
}

// swoosh is the smear a fast limb or pole leaves for a frame: unlined, in the lightest tones.
function swoosh(plate, s) {
  plate.group(0, (g) => {
    g.form([COAT[3], COAT[4], WHITE[2]], s, { curve: false, flat: 0.6 });
  });
}

export function draw(plate, p) {
  const f = frame(p.sh, angle(p.hip, p.sh) - 90);
  const shR = f(lerp(-9, -4, p.tw), -1.6), shL = f(lerp(9, 4, p.tw), -2);
  const hR = [p.hip[0] - 3.4, p.hip[1]], hL = [p.hip[0] + 3.4, p.hip[1] - 0.6];
  const body = torso(plate, p, shR, shL);
  if (p.swoosh) swoosh(plate, p.swoosh);
  if (p.poleBack) drawPole(plate, polePoints(p));
  body.back();
  if (p.armBack) { sleeve(plate, shR, p.hR, p.eR ?? -1, false); fist(plate, p.hR, p.gR ?? 0, false); }
  leg(plate, hR, p.fR, p.kR ?? 1, false);
  leg(plate, hL, p.fL, p.kL ?? 1, true);
  body.front();
  head(plate, add(f(1, 2), p.head), (p.head[2] ?? 0) + (angle(p.hip, p.sh) - 90) * 0.4, p.face, p.braid);
  if (!p.armBack) sleeve(plate, shR, p.hR, p.eR ?? -1, false);
  if (!p.poleBack) drawPole(plate, polePoints(p));
  if (!p.armBack) fist(plate, p.hR, p.gR ?? 0, false);
  sleeve(plate, shL, p.hL, p.eL ?? -1, true);
  fist(plate, p.hL, p.gL ?? 0, true);
}

const folded = (at, a, back = 2) => ({ at, a, back, fore: 78 - back, fold: [178, -178] });
const straight = (at, a, back) => ({ at, a, back, fore: 78 - back, fold: [0, 0] });

export const POSES = {
  stance: STANCE,
  crouch: P({ hip: [-5, 20], sh: [2, 41], head: [2, -1], hL: [21, 36], hR: [-3, 23], fL: [15, 0, 0], fR: [-16, 0, 0], braid: [-14, -9], tail: [-10, 6], pole: straight('R', 26, 26) }),
  block: P({ hip: [-5, 40], sh: [-4, 63], head: [0, -1, -6], tw: 0.5, hL: [16, 66], hR: [11, 43], fL: [12, 0, 0], fR: [-18, 0, 0], pole: { at: 'R', a: 78, back: 26, fore: 52, fold: [0, 0] }, braid: [-13, -15] }),
  blockLow: P({ hip: [-7, 20], sh: [-3, 40], head: [0, -1, -6], tw: 0.5, hL: [17, 40], hR: [12, 18], fL: [12, 0, 0], fR: [-18, 0, 0], tail: [-9, 6], pole: { at: 'R', a: 78, back: 14, fore: 58, fold: [0, 0] }, braid: [-12, -11] }),

  rise: P({ hip: [0, 44], sh: [4, 68], hL: [20, 76], hR: [-6, 56], fL: [9, 14, -30], fR: [-9, 6, -50], pole: straight('R', 38, 30), braid: [-9, -19], tail: [-3, -5] }),
  peak: P({ hip: [-2, 46], sh: [6, 66], head: [0, 0, -8], hL: [24, 58], hR: [0, 50], fL: [12, 24, -20], fR: [-14, 22, -50], pole: straight('R', 18, 30), braid: [-16, -4], tail: [-9, 3] }),
  fall: P({ hip: [-1, 45], sh: [3, 68], hL: [24, 70], hR: [-6, 62], fL: [9, 7, -18], fR: [-12, 10, -40], pole: straight('R', 16, 32), braid: [-8, 10], tail: [-7, 11] }),
  land: P({ hip: [-4, 27], sh: [3, 48], head: [2, -1, -6], hL: [21, 40], hR: [-4, 32], pole: straight('R', 22, 28), braid: [-12, 4], tail: [-9, 7] }),

  lp0: P({ hip: [-4, 40], sh: [-2, 64], hL: [9, 62], hR: [-12, 50], tw: 0, pole: folded('L', 18, 8) }),
  lp1: P({ hip: [2, 40], sh: [7, 63], head: [1, -1], hL: [26, 66], hR: [-10, 48], fL: [18, 0, 0], tw: 0.7, face: 'yell', pole: folded('L', 0, 3), braid: [-18, -4], tail: [-12, 2], swoosh: [[16, 72], [44, 69], [53, 66], [44, 62], [16, 60]] }),
  lp2: P({ hip: [0, 40], sh: [3, 64], hL: [20, 62], hR: [-9, 47], tw: 0.4, pole: folded('L', 14, 6) }),

  hp0: P({ hip: [-7, 38], sh: [-9, 62], head: [2, 0, 4], hL: [2, 53], hR: [-24, 50], fL: [13, 0, 0], fR: [-20, 0, 0], tw: 0, pole: folded('R', 8, 0), braid: [-9, -17] }),
  hp1: P({ hip: [-3, 36], sh: [-3, 60], hL: [12, 52], hR: [-14, 50], fL: [20, 4, 14], fR: [-20, 0, 0], tw: 0.3, pole: { at: 'R', a: -6, back: 6, fore: 72, fold: [68, -84] }, braid: [-15, -10] }),
  hp2: P({ hip: [6, 33], sh: [12, 55], head: [2, -1, -4], hL: [33, 51], hR: [10, 50], fL: [28, 0, 0], fR: [-22, 0, 0], tw: 0.8, face: 'yell', pole: straight('R', 1, 16), braid: [-22, 2], tail: [-14, 4], swoosh: [[18, 58], [52, 56], [73, 51.5], [52, 46], [18, 44]] }),
  hp3: P({ hip: [4, 34], sh: [9, 56], head: [2, -1, -2], hL: [28, 49], hR: [5, 47], fL: [26, 0, 0], fR: [-21, 0, 0], tw: 0.6, pole: straight('R', 0, 18), braid: [-18, -8], tail: [-10, 1] }),
  hp4: P({ hip: [0, 37], sh: [4, 60], hL: [22, 50], hR: [-2, 42], fL: [20, 0, 0], fR: [-18, 0, 0], tw: 0.4, pole: straight('R', 14, 24) }),

  lk0: P({ hip: [-4, 34], sh: [-5, 57], hL: [6, 54], hR: [-18, 44], fL: [12, 10, -10], fR: [-14, 0, 0], armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] } }),
  lk1: P({ hip: [4, 27], sh: [-6, 46], head: [1, 0, 6], hL: [6, 43], hR: [-20, 34], fL: [44, 2, 10], fR: [-8, 0, 0], tw: 0, face: 'yell', armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] }, braid: [-10, 12], tail: [-10, 5], swoosh: [[4, 20], [28, 20], [50, 13], [58, 5], [44, 9], [24, 14]] }),
  lk2: P({ hip: [-1, 32], sh: [-4, 54], hL: [8, 52], hR: [-18, 42], fL: [24, 3, 6], fR: [-13, 0, 0], armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] }, braid: [-13, -8] }),

  hk0: P({ hip: [-5, 39], sh: [-10, 61], head: [1, 0, 4], hL: [6, 58], hR: [-22, 48], fL: [2, 12, -30], fR: [-12, 0, 0], tw: 0, pole: { pts: [[-28, 0], [-26, 26], [-23, 52], [-20, 78]] }, poleBack: true, armBack: true, braid: [-10, -16] }),
  hk1: P({ hip: [2, 44], sh: [-6, 65], hL: [6, 64], hR: [-20, 50], fL: [24, 36, 40], fR: [-6, 0, 0], tw: 0.2, pole: { pts: [[-28, 0], [-26, 26], [-23, 52], [-20, 78]] }, poleBack: true, armBack: true, braid: [-16, -6] }),
  hk2: P({ hip: [11, 44], sh: [-7, 58], head: [2, 0, 10], hL: [5, 60], hR: [-22, 42], fL: [65, 28, 78], fR: [2, 0, 0], tw: 0, face: 'yell', pole: { pts: [[-30, 0], [-28, 26], [-24, 52], [-20, 78]] }, poleBack: true, armBack: true, braid: [-15, 7], tail: [-12, -2], swoosh: [[2, 12], [28, 15], [52, 24], [66, 40], [60, 22], [40, 9], [18, 5]] }),
  hk3: P({ hip: [7, 43], sh: [-5, 60], hL: [6, 58], hR: [-21, 44], fL: [44, 24, 40], fR: [-1, 0, 0], tw: 0, pole: { pts: [[-29, 0], [-27, 26], [-24, 52], [-20, 78]] }, poleBack: true, armBack: true, braid: [-16, -3] }),
  hk4: P({ hip: [1, 40], sh: [-3, 62], hL: [10, 58], hR: [-18, 46], fL: [24, 5, 14], fR: [-10, 0, 0], tw: 0.1, pole: { pts: [[-28, 0], [-24, 25], [-19, 50], [-13, 75]] }, poleBack: true, armBack: true }),

  alk: P({ hip: [0, 34], sh: [-5, 56], head: [1, 0, 4], hL: [12, 58], hR: [-20, 48], fL: [43, 3, -4], fR: [2, 16, -30], pole: straight('R', 24, 34), face: 'yell', braid: [-9, 9], tail: [-9, 10] }),
  ahk0: P({ hip: [0, 42], sh: [-2, 65], hL: [14, 64], hR: [-16, 56], fL: [18, 26, 20], fR: [-8, 16, -40], pole: straight('R', 30, 32), braid: [-14, 2], tail: [-9, 6] }),
  ahk: P({ hip: [6, 40], sh: [-7, 58], head: [1, 0, 6], hL: [6, 66], hR: [-24, 54], fL: [63, 25, 60], fR: [6, 16, -50], pole: straight('R', 40, 34), face: 'yell', braid: [-12, 8], tail: [-13, 5], swoosh: [[4, 58], [32, 60], [56, 52], [69, 36], [54, 44], [30, 50]] }),

  th0: P({ hip: [-2, 39], sh: [2, 62], hL: [22, 64], hR: [6, 50], pole: straight('R', 62, 26), tw: 0.4 }),
  th1: P({ hip: [4, 38], sh: [9, 60], head: [1, -1, -4], hL: [32, 56], hR: [18, 40], fL: [22, 0, 0], tw: 0.8, face: 'yell', pole: straight('R', 72, 24), braid: [-18, -4] }),
  hold: P({ hip: [0, 38], sh: [-2, 61], hL: [24, 60], hR: [14, 42], fL: [18, 0, 0], tw: 0.6, face: 'yell', pole: straight('R', 78, 26), braid: [-12, -14] }),
  toss: P({ hip: [6, 34], sh: [13, 54], head: [2, -2, -10], hL: [36, 42], hR: [16, 36], fL: [26, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell', pole: straight('R', 12, 20), braid: [-18, 8], tail: [-14, 8] }),

  hurt: P({ poleBack: true, hip: [-6, 39], sh: [-14, 59], head: [-1, -1, 22], hL: [6, 52], hR: [-28, 48], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0, face: 'hurt', pole: straight('R', 58, 24), braid: [6, -18], tail: [2, 0] }),
  hurt2: P({ poleBack: true, hip: [-5, 39], sh: [-10, 61], head: [0, -1, 12], hL: [10, 50], hR: [-22, 46], fL: [13, 0, 0], fR: [-17, 0, 0], tw: 0, face: 'hurt', pole: straight('R', 48, 24), braid: [-4, -19] }),
  gut: P({ hip: [-9, 36], sh: [2, 55], head: [3, -3, -26], hL: [7, 38], hR: [-3, 36], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0.6, face: 'hurt', pole: straight('R', 10, 34), braid: [4, 12], tail: [-4, 3] }),
  blocked: P({ hip: [-9, 38], sh: [-10, 60], head: [0, -1, -4], tw: 0.5, hL: [11, 64], hR: [6, 40], fL: [11, 0, 0], fR: [-21, 0, 0], pole: straight('R', 84, 26), braid: [-6, -18] }),
  grabbed: P({ hip: [-3, 40], sh: [-9, 60], head: [0, 0, 14], hL: [8, 74], hR: [-24, 72], fL: [10, 8, -30], fR: [-10, 9, -40], tw: 0, face: 'hurt', pole: straight('R', 100, 30), braid: [-6, -18] }),
  tumble: P({ hip: [-2, 40], sh: [-8, 62], head: [-1, -1, 20], hL: [14, 74], hR: [-24, 72], fL: [20, 14, 10], fR: [2, 6, -20], tw: 0, face: 'hurt', pole: straight('R', 120, 24), braid: [-14, 6], tail: [-12, 0], spin: [62, 0, 38] }),
  down: P({ hip: [-2, 40], sh: [-3, 64], head: [0, 0, 0], hL: [15, 54], hR: [2, 50], fL: [5, 1, -35], fR: [-3, 6, -35], tw: 0.7, face: 'out', pole: { pts: [[-11, 6], [-11, 32], [-11, 58], [-11, 84]] }, poleBack: true, braid: [-4, 9], tail: [2, 6], spin: [90, 0, 0], shift: [42, 12] }),
  kneel: P({ hip: [-8, 22], sh: [2, 41], head: [3, -3, -20], hL: [20, 34], hR: [6, 20], fL: [13, 0, 0], fR: [-22, 8, -40], face: 'out', pole: { at: 'R', a: 62, back: 20, fore: 56, fold: [0, 0] }, braid: [-6, -16], tail: [-10, 6] }),

  win0: P({ hip: [0, 43], sh: [0, 68], hL: [14, 52], hR: [-13, 62], fL: [8, 0, 0], fR: [-9, 0, 0], tw: 0, face: 'smile', pole: { pts: [[-17, 0], [-17, 26], [-17, 52], [-17, 78]] }, braid: [-10, -20], tail: [-6, -2] }),
  win1: P({ hip: [0, 43], sh: [0, 68], head: [0, 0, 5], hL: [22, 88], hR: [-13, 62], fL: [8, 0, 0], fR: [-9, 0, 0], tw: 0, face: 'smile', eL: 1, pole: { pts: [[-17, 0], [-17, 26], [-17, 52], [-17, 78]] }, braid: [-15, -16], tail: [-9, 0] }),
  intro0: P({ hip: [0, 43], sh: [1, 67], hL: [16, 50], hR: [-10, 46], fL: [8, 0, 0], fR: [-9, 0, 0], pole: folded('L', 40, 4), braid: [-10, -20], tail: [-5, -2] }),
  intro1: P({ hip: [-1, 42], sh: [1, 66], hL: [20, 58], hR: [-7, 45], fL: [11, 0, 0], fR: [-12, 0, 0], pole: { at: 'L', a: -20, back: 6, fore: 72, fold: [95, -60] }, braid: [-14, -14] }),
};

// Loops that are easier to compute than to pose.
for (let i = 0; i < 6; i++) {
  const b = Math.sin((i / 6) * 2 * Math.PI), c = Math.cos((i / 6) * 2 * Math.PI);
  POSES[`idle${i}`] = P({ hip: [-2, 40.6 + b * 0.6], sh: [1, 64.4 + b * 1.4], hL: [23 + c * 0.5, 59.4 + b * 1.6], hR: [-4, 44.6 + b], braid: [-15 + c * 2.5, -13 + b * 2], tail: [-9 + c * 1.6, 0] });
}
for (let i = 0; i < 8; i++) {
  const t = (i / 8) * 2 * Math.PI, step = (u) => [Math.cos(u) * 10, Math.max(0, -Math.sin(u)) * 7], [lx, ly] = step(t), [rx, ry] = step(t + Math.PI);
  const bob = Math.abs(Math.sin(t)) * 1.8;
  POSES[`walk${i}`] = P({ hip: [0, 40 + bob], sh: [4, 64 + bob], hL: [25 - lx * 0.12, 59 + bob], hR: [-2, 45 + bob], fL: [11 + lx, ly, ly * -2.4], fR: [-12 + rx, ry, ry * -4], braid: [-17, -10 + Math.cos(2 * t) * 2.5], tail: [-12 - Math.sin(t) * 2, 2] });
}
