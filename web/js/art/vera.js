// Vera Cross, the last of her unit. A black field jacket with one red armband, a harness, high boots, dark
// red hair in a tail tied so tight that nothing can hold it, and a steel staff in three lengths.
import { A, B, CC, D, HAIR, INK, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, LANKY, bones, calf, ear, face, fist, fore, locks, neck, shade, sheet, shoe, stand, strand, swoosh, thigh, trunk, upper } from './body.js';
import { cycles, tall, upright } from './poses.js';

// skin, hair, five tones of A and of B, three of C and of D, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const FAIR = ['#4c2028', '#8c4c48', '#c08068', '#e8b090', '#f4d0b4', '#f8e8d4'];
export const PALETTES = [
  set(FAIR, ['#30080c', '#601018', '#982420', '#d04c30', '#f0986c'], ['#080c14', '#181e2c', '#2c3648', '#485870', '#8494ac'], ['#0a0a10', '#1a1a24', '#2e2e3c', '#4a4a5c', '#7c7c90'], ['#480810', '#98182c', '#e04850'], ['#404858', '#98a4b4', '#f0f4f8'], '#3c8c58', '#b04048'),
  set(FAIR, ['#101018', '#24242e', '#404050', '#646478', '#a4a4bc'], ['#1c1008', '#3c2616', '#64442a', '#907048', '#c8ac80'], ['#100c0a', '#241c18', '#3c302a', '#5c4c42', '#908070'], ['#203018', '#487030', '#90b860'], ['#483c28', '#a08c60', '#f0e4b8'], '#4878a8', '#a84850'),
  set(FAIR, ['#403420', '#806838', '#bc9c50', '#e8d080', '#f8f4c8'], ['#200810', '#441020', '#701c34', '#a03c54', '#d88898'], ['#0c0c10', '#1e1e26', '#34343e', '#545462', '#8c8c9c'], ['#181820', '#484858', '#a0a0b0'], ['#404858', '#98a4b4', '#f0f4f8'], '#6888b0', '#b83c50'),
  set(FAIR, ['#383c48', '#686e80', '#a0a8b8', '#d4d8e0', '#f8f8f8'], ['#081810', '#143020', '#26503a', '#447858', '#88b498'], ['#0c100e', '#1c2420', '#303c36', '#4c5c54', '#80948a'], ['#583008', '#b06810', '#f0b850'], ['#404848', '#90a098', '#e8f0e8'], '#a07020', '#a84458'),
];

const FACE = { // long and even, high in the cheek
  skull: [[-4.8, 13.4], [0, 15.6], [4.5, 13.8], [5.3, 10.6], [5, 8.8], [6.2, 6.4], [5.3, 5.6], [5.2, 3.4], [4.3, 0.8], [2.4, -0.8], [0.2, -0.2], [-3.4, 3.4], [-5, 9]],
  cheek: [[-4.6, 8.6], [-1.8, 7], [-0.6, 3.6], [1.4, -0.6], [-3, -0.6]], from: [-0.6, 10.4],
  rows: {
    set: ['.bbbb....', 'bb..b.bbb', '.........', '.kkkkk.kk', 'k.eiik.ei', '..eii..ei', '.........', '.........', '.....2...', '.....22..', '.........', '...llll..', '..00000..', '...lll...'],
    smile: ['.bbbb.bbb', 'bb..b....', '.........', '.kkkkk.kk', 'k.eiik.ei', '...ii...i', '.........', '.........', '.....2...', '.....22..', '.......0.', '..lllll..', '...000...', '...lll...'],
    yell: ['bb.....b.', '.bbb.bbb.', '.........', '.kkkkk.kk', '..eiik.ei', '..eii..ei', '.........', '.........', '.....2...', '.....22..', '..lllll..', '..lwwwl..', '..lkkkl..', '...lll...'],
    hurt: ['.........', '...bb.bb.', '.bb.....b', '.........', '.........', '.kkkkk.kk', '.........', '.........', '.....2...', '.........', '...lll...', '..lkkkl..', '...lll...', '.........'],
    out: ['.........', '.bbbb.bbb', '.........', '.........', 'k.........', '.kkkkk.kk', '.........', '.........', '.....2...', '.....22..', '.........', '...llll..', '...000...', '....ll...'],
  },
};
const STANCE = {
  hip: [-4, 42], sh: [-4, 66], head: [0, 0, 4], hL: [22, 58], hR: [-5, 46], fL: [18, 0, 0], fR: [-13, 0, 0],
  tw: 0.2, face: 'set', pole: { at: 'R', a: 29, back: 28, fore: 50, fold: [0, 0] },
};
const P = (o) => ({ ...STANCE, ...o });


function hair(plate, f) {
  plate.group(INK, (g) => {
    g.form(HAIR, [f(6, 10.6), f(6.3, 13.6), f(3.8, 16.8), f(-0.8, 17.6), f(-5.2, 15.2), f(-6.4, 10.8), f(-4.6, 6.8), f(-3, 5.8), f(-2.8, 9.6), f(-1.6, 12.4), f(1, 13.4), f(3.8, 13)], { round: 0.75 });
    g.curve(HAIR[4], [f(4, 15), f(0, 16), f(-3.6, 14.6)], [0.55, 0.25]); g.curve(HAIR[1], [f(2, 13.8), f(-2.4, 14), f(-5.6, 13)], [0.4, 0.2]); g.curve(HAIR[0], [f(-2.6, 8), f(-4.4, 10.4)], 0.35);
  });
  plate.group(INK, (g) => locks(g, HAIR, [[[f(4.4, 14.4), f(6.6, 12), f(6.6, 8), f(5.6, 4.6)], 1.05, 0.05], [[f(-1.4, 12.6), f(-3, 9), f(-2.6, 4.4), f(-3, 1.6)], 1.15, 0.05]]));
}
// What moves by itself: the long tail, and the skirts of the jacket.
export const LOOSE = {
  tail: {
    chains: [
      { at: [-6, 15], n: 7, len: [4, 5, 5.4, 5.4, 5, 4.6, 4], rest: [158, 176, 206, 234, 252, 262, 266], k: [0.5, 0.26, 0.13, 0.08, 0.05, 0.03, 0.02], g: 0.24, drag: 0.93 },
    ],
    draw(plate, f, { pts }) {
      plate.group(INK, (g) => strand(g, HAIR, pts[0], (u) => (u < 0.12 ? 1.7 + u * 14 : 3.5 * Math.sqrt(Math.max(0.02, 1 - ((u - 0.12) / 0.92) ** 1.7))), { tip: 2.4, lines: [[-0.4, HAIR[1], 0.05, 0.95], [0.25, HAIR[2], 0.1, 1], [0.6, HAIR[4], 0.12, 0.6, 0.6], [-0.75, HAIR[0], 0.2, 0.7, 0.35]] }));
      plate.group(INK, (g) => g.ball(D, f(-5.8, 14.8), 1.9));
    },
  },
  coat: {
    chains: [[-7.4, 236, 0], [-4.4, 254, 0], [-1, 262, 1]].map(([x, a]) => ({ at: [x, 5], n: 4, len: [5, 6, 6, 5.4], rest: [a, a + 6, a + 8, a + 8], k: [0.3, 0.12, 0.07, 0.05], g: 0.2, drag: 0.9, wind: 1.1 })),
    draw(plate, f, { pts: [a, b, c] }) { // two tails, split at the back, with a steel hem
      plate.group(INK, (g) => sheet(g, A, [b, c], { bias: -0.34, hem: A[3], scallop: 1.6 }));
      plate.group(INK, (g) => { sheet(g, A, [a, b.map((q, i) => add(q, [-0.4 * i, 0]))], { bias: -0.12, hem: D[1], scallop: 1.8 }); g.curve(A[0], a.map((q, i) => mixp(q, b[i], 0.5)), [0.3, 0.45]); });
    },
  },
};
function leg(plate, l, lead) {
  const d = shade(lead, 0.2);
  plate.group(INK, (g) => {
    calf(g, B, LANKY, l, d, 0.2, 0, 0.4); thigh(g, B, LANKY, l, d + 0.06, 0.2);
    const n = angle(l.hip, l.knee), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w); g.line(B[0], [a(0.94, -3.6), a(0.84, 0.4)], 0.3); g.line(B[1], [a(0.12, -5), a(0.34, 0)], 0.35);
    if (lead) g.line(D[1], [a(0, 2), a(0.5, 2.6), a(0.96, 2)], 0.4);
  });
  shoe(plate, l, A, 'shoe', d - 0.1, INK);
  plate.group(INK, (g) => { calf(g, A, LANKY, l, d - 0.12, 0.9, 0.26, 1); const n = angle(l.knee, l.ankle), q = mixp(l.knee, l.ankle, 0.28); g.line(A[4], [polar(q, n + 90, 5.6), polar(q, n - 90, 5.6)], 0.8); g.line(D[1], [polar(mixp(l.knee, l.ankle, 0.8), n + 90, 4), polar(mixp(l.knee, l.ankle, 0.8), n - 90, 4)], 0.45); });
}
function arm(plate, a, lead) {
  const d = shade(lead, 0.16);
  plate.group(INK, (g) => fore(g, SKIN, LANKY, a, d));
  plate.group(INK, (g) => {
    upper(g, A, LANKY, a, d, 1); fore(g, A, LANKY, a, d, 1, 0, 0.5);
    const n = angle(a.elbow, a.hand), q = mixp(a.elbow, a.hand, 0.48), m = angle(a.sh, a.elbow); g.line(A[4], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.75);
    g.line(A[1], [polar(a.elbow, m + 100, 3), polar(a.elbow, m + 180, 1)], 0.35);
    if (lead) { const s = mixp(a.sh, a.elbow, 0.4), e = mixp(a.sh, a.elbow, 0.66); g.form(CC, [polar(s, m + 90, 4.6), polar(e, m + 90, 4.4), polar(e, m - 90, 4.4), polar(s, m - 90, 4.6)], { curve: false, bias: 0.1 }); } // the armband
  });
}

function trunkOf(plate, p, b) {
  const { t, len, shR, shL } = b, k = len / 24, w = LANKY.waist, q = 1 - p.tw * 0.2;
  neck(plate, LANKY, b);
  plate.group(INK, (g) => { g.form(SKIN, trunk(LANKY, b, p), { round: 0.3 }); g.form([B[1], B[2], B[3]], [t(-w - 1, 1), t(-w * q, 8 * k), t(-6 * q, 15 * k), t(6.8, 15 * k), t(w * 0.95, 8 * k), t(w + 1.2, 1)], { inside: true, round: 0.4 }); g.curve(B[0], [t(1.4, 10 * k), t(1.2, 3)], 0.3); });
  plate.group(INK, (g) => { // a black top, cut plain
    g.form([B[1], B[2], B[3]], [t(-5.4 * q, 9.6 * k), t(-6 * q, 17 * k), t(-2.4, 20.6 * k), t(0.2, 18.8 * k), t(3, 20.6 * k), t(7, 17.4 * k), t(6.8, 14 * k), t(5, 11 * k), t(4.6, 9.4 * k)], { bias: 0.16, round: 0.7 }); g.curve(B[4], [t(-2.2, 20 * k), t(0.4, 18.2 * k), t(3, 20 * k)], 0.35); g.curve(B[0], [t(-1, 14 * k), t(2, 12.8 * k), t(5.6, 13.4 * k)], 0.35);
  });
  plate.group(INK, (g) => { g.form(B, [t(-w - 1.6, 2.4), t(w + 1.4, 2.6), t(w + 2.4, -4), t(-w - 2.4, -4)], { curve: false, bias: 0.05 }); g.form(CC, [t(-w - 1.8, 3.2), t(w + 1.6, 3.4), t(w + 1.8, 0.8), t(-w - 2, 0.6)], { curve: false, bias: 0.05 }); g.dab(D[1], t(3, 2), 2.8, 2.6); g.dab(D[2], t(2.8, 2.4), 1.2, 0.8); });
  plate.group(INK, (g) => { // two short tails and the back of the jacket
    g.form(A, [add(shR, [-2.6, 0.2]), add(shR, [0.2, 3.8]), t(-2.4, len + 2), t(-3.4, 16 * k), t(-3.8, 8.4 * k), t(-8.4 * q, 4.6 * k), t(-7.4 * q, 12 * k)], { bias: -0.06 });
    g.curve(A[4], [t(-2.4, len + 1), t(-3.4, 16 * k), t(-3.8, 8.8 * k), t(-8, 5.2 * k)], 0.5); g.ball(D, t(-5.4, 14 * k), 0.7); g.ball(D, t(-5.4, 11 * k), 0.7);
  });
  plate.group(INK, (g) => { g.form(A, [add(shL, [2.6, 0.2]), add(shL, [-0.2, 3.8]), t(3, len + 2), t(6.6, 17 * k), t(6.2, 9 * k), t(8, 8.4 * k), t(8.6, 16 * k)], { bias: 0.06 }); g.curve(A[4], [t(3, len + 1), t(6.6, 17 * k), t(6.2, 9 * k)], 0.5); });
  plate.group(INK, (g) => { g.form(A, [t(-4.2, len + 1), t(-4.2, len + 5.4), t(-1.6, len + 5), t(-0.8, len + 1)], { curve: false }); g.form(A, [t(4.8, len + 1), t(4.6, len + 4.6), t(2.8, len + 4.4), t(2.2, len + 0.6)], { curve: false }); g.line(D[1], [t(-4.2, len + 4.8), t(-1.6, len + 4.4)], 0.4); });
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
      for (let k = 0; k < n; k++) g.limb([D[0], D[1], D[2]], mixp(pts[i], pts[i + 1], k / n), mixp(pts[i], pts[i + 1], (k + 1) / n), [1.45]);
    }
  });
  plate.group(INK, (g) => { for (const q of [pts[1], pts[2]]) g.limb([B[0], B[1], B[3]], polar(q, angle(pts[0], pts[3]), 0.9), polar(q, angle(pts[0], pts[3]) + 180, 0.9), [1.7]); });
  const a = angle(pts[2], pts[3]);
  plate.group(INK, (g) => { g.limb([B[1], B[3], WHITE], polar(pts[3], a + 180, 5), polar(pts[3], a, 0), [2.4, 2.9, 1.2]); });
}

export function draw(plate, p) {
  const b = bones(p, LANKY), { hL, hR } = p, turn = (h, e) => angle(e, h);
  if (p.swoosh) swoosh(plate, b, p.swoosh, [A[3], A[4], WHITE]);
  if (p.poleBack) drawPole(plate, polePoints(p));
  plate.loose('tail', b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD);
  const rear = () => arm(plate, b.aR, false), hand = () => fist(plate, hR, p.gR ?? turn(hR, b.aR.elbow), LANKY.hand, SKIN, -0.12);
  if (p.armBack) { rear(); hand(); }
  plate.loose('coat', p.hip, b.lean);
  leg(plate, b.R, false); leg(plate, b.L, true);
  trunkOf(plate, p, b);
  plate.group(INK, (g) => { g.limb([B[0], B[1], B[3]], add(b.shL, [-1.8, 3]), b.t(5.4, 3), [1]); g.limb([B[0], B[1], B[3]], add(b.shR, [1.6, 3]), b.t(-3.6, 3), [1]); g.dab(D[1], b.t(6, 12 * b.len / 24), 2, 2); });
  face(plate, b.head, p.face, FACE, { brow: HAIR[0], bias: 0.24 }); hair(plate, b.head);
  ear(plate, b.head);
  if (!p.armBack) rear();
  if (!p.poleBack) drawPole(plate, polePoints(p));
  if (!p.armBack) hand();
  arm(plate, b.aL, true);
  fist(plate, hL, p.gL ?? turn(hL, b.aL.elbow), LANKY.hand);
}

const folded = (at, a, back = 2) => ({ at, a, back, fore: 78 - back, fold: [178, -178] });
const straight = (at, a, back) => ({ at, a, back, fore: 78 - back, fold: [0, 0] });

const LOW = {
  stance: STANCE,
  crouch: P({ hip: [-5, 20], sh: [2, 41], head: [2, -1], hL: [21, 36], hR: [-3, 23], fL: [15, 0, 0], fR: [-16, 0, 0], pole: straight('R', 26, 26) }),
  block: P({ hip: [-5, 40], sh: [-4, 63], head: [0, -1, -6], tw: 0.5, hL: [16, 66], hR: [11, 43], fL: [12, 0, 0], fR: [-18, 0, 0], pole: { at: 'R', a: 78, back: 26, fore: 52, fold: [0, 0] } }),
  blockLow: P({ hip: [-7, 20], sh: [-3, 40], head: [0, -1, -6], tw: 0.5, hL: [17, 40], hR: [12, 18], fL: [12, 0, 0], fR: [-18, 0, 0], pole: { at: 'R', a: 78, back: 14, fore: 58, fold: [0, 0] } }),

  rise: P({ hip: [0, 44], sh: [4, 68], hL: [20, 76], hR: [-6, 56], fL: [9, 14, -30], fR: [-9, 6, -50], pole: straight('R', 38, 30) }),
  peak: P({ hip: [-2, 46], sh: [6, 66], head: [0, 0, -8], hL: [24, 58], hR: [0, 50], fL: [12, 24, -20], fR: [-14, 22, -50], pole: straight('R', 18, 30) }),
  fall: P({ hip: [-1, 45], sh: [3, 68], hL: [24, 70], hR: [-6, 62], fL: [9, 7, -18], fR: [-12, 10, -40], pole: straight('R', 16, 32) }),
  land: P({ hip: [-4, 27], sh: [3, 48], head: [2, -1, -6], hL: [21, 40], hR: [-4, 32], pole: straight('R', 22, 28) }),

  lp0: P({ hip: [-4, 40], sh: [-2, 64], hL: [9, 62], hR: [-12, 50], tw: 0, pole: folded('L', 18, 8) }),
  lp1: P({ hip: [2, 40], sh: [7, 63], head: [1, -1], hL: [26, 66], hR: [-10, 48], fL: [18, 0, 0], tw: 0.7, face: 'yell', pole: folded('L', 0, 3) }),
  lp2: P({ hip: [0, 40], sh: [3, 64], hL: [20, 62], hR: [-9, 47], tw: 0.4, pole: folded('L', 14, 6) }),

  hp0: P({ hip: [-7, 38], sh: [-9, 62], head: [2, 0, 4], hL: [2, 53], hR: [-24, 50], fL: [13, 0, 0], fR: [-20, 0, 0], tw: 0, pole: folded('R', 8, 0) }),
  hp1: P({ hip: [-3, 36], sh: [-3, 60], hL: [12, 52], hR: [-14, 50], fL: [20, 4, 14], fR: [-20, 0, 0], tw: 0.3, pole: { at: 'R', a: -6, back: 6, fore: 72, fold: [68, -84] } }),
  hp2: P({ hip: [6, 33], sh: [12, 55], head: [2, -1, -4], hL: [33, 51], hR: [10, 50], fL: [28, 0, 0], fR: [-22, 0, 0], tw: 0.8, face: 'yell', pole: straight('R', 1, 16) }),
  hp3: P({ hip: [4, 34], sh: [9, 56], head: [2, -1, -2], hL: [28, 49], hR: [5, 47], fL: [26, 0, 0], fR: [-21, 0, 0], tw: 0.6, pole: straight('R', 0, 18) }),
  hp4: P({ hip: [0, 37], sh: [4, 60], hL: [22, 50], hR: [-2, 42], fL: [20, 0, 0], fR: [-18, 0, 0], tw: 0.4, pole: straight('R', 14, 24) }),

  lk0: P({ hip: [-4, 34], sh: [-5, 57], hL: [6, 54], hR: [-18, 44], fL: [12, 10, -10], fR: [-14, 0, 0], armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] } }),
  lk1: P({ hip: [4, 27], sh: [-6, 46], head: [1, 0, 6], hL: [6, 43], hR: [-20, 34], fL: [44, 2, 10], fR: [-8, 0, 0], tw: 0, face: 'yell', armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] } }),
  lk2: P({ hip: [-1, 32], sh: [-4, 54], hL: [8, 52], hR: [-18, 42], fL: [24, 3, 6], fR: [-13, 0, 0], armBack: true, poleBack: true, pole: { pts: [[-26, 1], [-23, 27], [-20, 53], [-17, 79]] } }),

  hk0: P({ hip: [-5, 39], sh: [-10, 61], head: [1, 0, 4], hL: [6, 58], hR: [-22, 48], fL: [2, 12, -30], fR: [-12, 0, 0], tw: 0, pole: { pts: [[-28, 0], [-26, 26], [-23, 52], [-20, 78]] }, poleBack: true, armBack: true }),
  hk1: P({ hip: [2, 44], sh: [-6, 65], hL: [6, 64], hR: [-20, 50], fL: [24, 36, 40], fR: [-6, 0, 0], tw: 0.2, pole: { pts: [[-28, 0], [-26, 26], [-23, 52], [-20, 78]] }, poleBack: true, armBack: true }),
  hk2: P({ hip: [11, 44], sh: [-7, 58], head: [2, 0, 10], hL: [5, 60], hR: [-22, 42], fL: [65, 28, 78], fR: [2, 0, 0], tw: 0, face: 'yell', pole: { pts: [[-30, 0], [-28, 26], [-24, 52], [-20, 78]] }, poleBack: true, armBack: true, swoosh: ['L', 60] }),
  hk3: P({ hip: [7, 43], sh: [-5, 60], hL: [6, 58], hR: [-21, 44], fL: [44, 24, 40], fR: [-1, 0, 0], tw: 0, pole: { pts: [[-29, 0], [-27, 26], [-24, 52], [-20, 78]] }, poleBack: true, armBack: true }),
  hk4: P({ hip: [1, 40], sh: [-3, 62], hL: [10, 58], hR: [-18, 46], fL: [24, 5, 14], fR: [-10, 0, 0], tw: 0.1, pole: { pts: [[-28, 0], [-24, 25], [-19, 50], [-13, 75]] }, poleBack: true, armBack: true }),

  alk: P({ hip: [0, 34], sh: [-5, 56], head: [1, 0, 4], hL: [12, 58], hR: [-20, 48], fL: [43, 3, -4], fR: [2, 16, -30], pole: straight('R', 24, 34), face: 'yell' }),
  ahk0: P({ hip: [0, 42], sh: [-2, 65], hL: [14, 64], hR: [-16, 56], fL: [18, 26, 20], fR: [-8, 16, -40], pole: straight('R', 30, 32) }),
  ahk: P({ hip: [6, 40], sh: [-7, 58], head: [1, 0, 6], hL: [6, 66], hR: [-24, 54], fL: [63, 25, 60], fR: [6, 16, -50], pole: straight('R', 40, 34), face: 'yell', swoosh: ['L', 56] }),

  th0: P({ hip: [-2, 39], sh: [2, 62], hL: [22, 64], hR: [6, 50], pole: straight('R', 62, 26), tw: 0.4 }),
  th1: P({ hip: [4, 38], sh: [9, 60], head: [1, -1, -4], hL: [32, 56], hR: [18, 40], fL: [22, 0, 0], tw: 0.8, face: 'yell', pole: straight('R', 72, 24) }),
  hold: P({ hip: [0, 38], sh: [-2, 61], hL: [24, 60], hR: [14, 42], fL: [18, 0, 0], tw: 0.6, face: 'yell', pole: straight('R', 78, 26) }),
  toss: P({ hip: [6, 34], sh: [13, 54], head: [2, -2, -10], hL: [36, 42], hR: [16, 36], fL: [26, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell', pole: straight('R', 12, 20) }),

  hurt: P({ poleBack: true, hip: [-6, 39], sh: [-14, 59], head: [-1, -1, 22], hL: [6, 52], hR: [-28, 48], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0, face: 'hurt', pole: straight('R', 58, 24) }),
  hurt2: P({ poleBack: true, hip: [-5, 39], sh: [-10, 61], head: [0, -1, 12], hL: [10, 50], hR: [-22, 46], fL: [13, 0, 0], fR: [-17, 0, 0], tw: 0, face: 'hurt', pole: straight('R', 48, 24) }),
  gut: P({ hip: [-9, 36], sh: [2, 55], head: [3, -3, -26], hL: [7, 38], hR: [-3, 36], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0.6, face: 'hurt', pole: straight('R', 10, 34) }),
  blocked: P({ hip: [-9, 38], sh: [-10, 60], head: [0, -1, -4], tw: 0.5, hL: [11, 64], hR: [6, 40], fL: [11, 0, 0], fR: [-21, 0, 0], pole: straight('R', 84, 26) }),
  grabbed: P({ hip: [-3, 40], sh: [-9, 60], head: [0, 0, 14], hL: [8, 74], hR: [-24, 72], fL: [10, 8, -30], fR: [-10, 9, -40], tw: 0, face: 'hurt', pole: straight('R', 100, 30) }),
  tumble: P({ hip: [-2, 40], sh: [-8, 62], head: [-1, -1, 20], hL: [14, 74], hR: [-24, 72], fL: [20, 14, 10], fR: [2, 6, -20], tw: 0, face: 'hurt', pole: straight('R', 120, 24), spin: [62, 0, 38] }),
  down: P({ hip: [-2, 40], sh: [-3, 64], head: [0, 0, 0], hL: [15, 54], hR: [2, 50], fL: [5, 1, -35], fR: [-3, 6, -35], tw: 0.7, face: 'out', pole: { pts: [[-11, 6], [-11, 32], [-11, 58], [-11, 84]] }, poleBack: true, spin: [90, 0, 0], shift: [42, 12] }),
  kneel: P({ hip: [-8, 22], sh: [2, 41], head: [3, -3, -20], hL: [20, 34], hR: [6, 20], fL: [13, 0, 0], fR: [-22, 8, -40], face: 'out', pole: { at: 'R', a: 62, back: 20, fore: 56, fold: [0, 0] } }),

  win0: P({ hip: [0, 43], sh: [0, 68], hL: [17, 54], eL: -1, hR: [-13, 62], fL: [8, 0, 0], fR: [-9, 0, 0], tw: 0, face: 'smile', pole: { pts: [[-17, 0], [-17, 26], [-17, 52], [-17, 78]] } }),
  win1: P({ hip: [0, 43], sh: [0, 68], head: [0, 0, 2], hL: [9, 87], gL: 140, hR: [-13, 62], fL: [8, 0, 0], fR: [-9, 0, 0], tw: 0, face: 'set', eL: -1, pole: { pts: [[-17, 0], [-17, 26], [-17, 52], [-17, 78]] } }),
  win2: P({ hip: [1, 43], sh: [-1, 68], head: [0, 0, 8], hL: [12, 47], hR: [-13, 62], eL: 1, fL: [10, 0, 0], fR: [-7, 0, 0], tw: 0.1, face: 'smile', pole: { pts: [[-17, 0], [-17, 26], [-17, 52], [-17, 78]] } }),
  intro0: P({ hip: [0, 43], sh: [1, 67], hL: [16, 50], eL: 1, hR: [-10, 46], fL: [8, 0, 0], fR: [-9, 0, 0], pole: folded('L', 40, 4) }),
  intro1: P({ hip: [-1, 42], sh: [1, 66], hL: [20, 58], hR: [-7, 45], fL: [11, 0, 0], fR: [-12, 0, 0], pole: { at: 'L', a: -20, back: 6, fore: 72, fold: [95, -60] } }),
};

// Waiting, Vera spins the staff: ten turns of a sixth.
for (let i = 0; i < 6; i++) LOW[`fig${i}`] = P({ hip: [-3, 43], sh: [-3, 67], hL: [25, 64 + Math.sin(i) * 1.5], hR: [-14, 49], tw: 0.1, pole: { at: 'L', a: 29 - i * 60, back: 39, fore: 39, fold: [0, 0] } });
export const FIDGET = [...Array.from({ length: 12 }, (_, i) => [`fig${i % 6}`, 3]), ['intro1', 8]];
export const WIN = [['win1', 40], ['win2', 40]], TEMPO = 9;
export const POSES = stand(cycles(upright(tall(LOW, 47, 5, /^(stance|block|blocked|lp\d|hp4|th0|hold|hurt2?|intro1|fig\d)$/), 43, 50.5), { stride: 11, bounce: 0.9, lift: 6, idle: (a, s, c) => ({ hip: [c * 0.6, s * 0.4 - 0.3], sh: [c * 0.3, s * 1.1 - 0.4], hL: [c * 0.5, s * 2.2], hR: [-c * 0.4, -s * 1.1], pole: { at: 'R', a: 29 + s * 2.4, back: 28, fore: 50, fold: [0, 0] } }) }), LANKY);
