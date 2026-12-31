// Noor Vesper, who owns the Midnight House and most of what is owed in this town. A tail-coat of
// violet velvet, gloves, heels, a fringe cut with a ruler, and one hand behind her back: she fights
// with the other.
import { A, B, CC, D, HAIR, INK, LIP, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, REGENT, bones, face, fist, fore, palm, shade, sheet, shoe, swoosh, throat, trunk, upper, wholeLeg } from './body.js';
import { striker } from './poses.js';

// skin, hair, velvet, gloves and trousers, silk, gold, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const DUSK = ['#281028', '#583048', '#985c58', '#c88c70', '#e8b890', '#f8dcb8'];
export const PALETTES = [
  set(DUSK, ['#08080c', '#141424', '#24284c', '#404c88', '#90a8f0'], ['#100820', '#281048', '#481c80', '#7038b0', '#b080f0'], ['#080810', '#181828', '#2c2c48', '#484870', '#8888b8'], ['#505070', '#a8a8c8', '#f0f0f8'], ['#785010', '#e0a828', '#f8f0a0'], '#e8a010', '#981840'),
  set(DUSK, ['#585068', '#8880a0', '#b8b0d0', '#e0d8f0', '#f8f8f8'], ['#041818', '#083830', '#106850', '#28a078', '#88e8b8'], ['#080c0c', '#142020', '#283838', '#446060', '#80a8a0'], ['#686040', '#b8b080', '#f8f8d8'], ['#606878', '#b0b8c8', '#f8f8f8'], '#38b070', '#a02840'),
  set(DUSK, ['#180408', '#400810', '#781420', '#b02c38', '#f08078'], ['#101014', '#24242c', '#40404c', '#686878', '#a8a8b8'], ['#18060c', '#380c1c', '#601830', '#902c4c', '#d06888'], ['#585060', '#b0a8b8', '#f8f0f8'], ['#701018', '#d02838', '#f88880'], '#7890b0', '#c01830'),
  set(DUSK, ['#080c18', '#101c38', '#183868', '#2868a8', '#80c8f8'], ['#282030', '#584860', '#9888a0', '#d0c0d0', '#f8f0f8'], ['#100c20', '#201c40', '#383470', '#5850a0', '#9890e0'], ['#203860', '#5888c0', '#b8e0f8'], ['#083848', '#1890a8', '#88f0f0'], '#3090d8', '#883868'),
];

const FACE = { // narrow, high in the cheek, pointed at the chin
  skull: [[-4.8, 13.4], [0, 15.4], [4.4, 13.6], [5.2, 10.4], [4.9, 8.6], [6.1, 6.2], [5.1, 5.4], [4.9, 3.2], [3.2, 0.4], [1.6, -0.9], [-0.2, 0], [-3.4, 3.8], [-5, 9]],
  cheek: [[-4.6, 9], [-1.6, 7.4], [-0.4, 4], [1.2, -0.6], [-3, -0.4]], from: [-0.4, 10.2],
  rows: {
    set: ['.........', '.........', '.tttttttt', '.kkkkk.kk', 'kwwiik.wi', '.wwiik.wi', '..wii..wk', '.........', '.....2...', '.....22..', '.........', '...llll..', '..l0000l.', '...lll...'],
    smile: ['.........', '.........', '.tttttttt', '.ttttt.tt', '.kkkkk.kk', 'k.wiik.wi', '..wii..wk', '.........', '.....2...', '.....22.l', '.......l.', '..lllll..', '...000l..', '...lll...'],
    yell: ['.........', '.bb...b..', '.ttbbbbtt', '.kkkkk.kk', 'kwwiik.wi', '.wwiik.wi', '..wii..wk', '.........', '.....2...', '.....22..', '..lllll..', '..lwwwl..', '..lkkkl..', '...lll...'],
    hurt: ['.........', '...bb.bb.', '.bb.....b', '.........', '.tttt.ttt', '.kkkkk.kk', '.........', '.........', '.....2...', '.........', '...lll...', '..lkkkl..', '...lll...', '.........'],
    out: ['.........', '.........', '.........', '..tttt.tt', 'kttttt.tt', '.kkkkk.kk', '.........', '.........', '.....2...', '.....22..', '.........', '...llll..', '..l000l..', '...lll...'],
  },
};
// The fringe and the crown do not move. They would not dare.
const crown = (plate, f) => plate.group(INK, (g) => {
  g.form(HAIR, [f(6.6, 9.9), f(6.9, 12.6), f(5, 16.4), f(0.6, 18.4), f(-4.4, 17), f(-7, 12.6), f(-7.2, 7), f(-6.4, 2.4), f(-2.2, 2.4), f(-1.9, 9.9)], { curve: false, round: 0.8, bias: -0.06 });
  g.form(HAIR[1], [f(6.4, 9.6), f(6.4, 11.4), f(1, 13), f(-2.2, 12.4), f(-2, 9.6)], { curve: false, inside: true });
  for (const x of [-0.8, 0.8, 2.4, 4, 5.4]) g.line(HAIR[0], [f(x, 9.6), f(x * 0.94, 12.4)], 0.2);
  g.curve(HAIR[4], [f(5.6, 14.2), f(2, 15.6), f(-2.4, 14.6)], [0.55, 0.35]); g.curve(HAIR[3], [f(-4.4, 14.4), f(-5.8, 11), f(-6, 7)], [0.5, 0.25]); g.curve(HAIR[0], [f(0.4, 18), f(-1.4, 14), f(-2, 9.8)], [0.3, 0.45]);
});
export const LOOSE = {
  veil: { // straight down to the waist, and cut there
    chains: [[-7, 12, 244], [-6, 10, 252], [-4.4, 8, 260], [-2.8, 6, 266]].map(([x, y, a], i) => ({ at: [x, y], n: 6, len: [5, 5.6, 5.8, 5.8, 5.4, 4.8], rest: [a, a + 4, a + 5, a + 4, a + 3, a + 2], k: [0.4, 0.17, 0.09, 0.05, 0.035, 0.025], g: 0.26, drag: 0.925 - i * 0.006, wind: 0.9 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => { sheet(g, HAIR, pts, { bias: -0.12, fold: HAIR[0], scallop: 0.2, round: 0.3 }); g.curve(HAIR[3], pts[1].map((q, i) => mixp(q, pts[0][i], 0.35)), [0.5, 0.35]); }); },
  },
  lock: { // and one lock over the shoulder in front
    chains: [[-2.4, 7, 262], [0.4, 6.6, 268]].map(([x, y, a]) => ({ at: [x, y], n: 4, len: [4, 4.4, 4.4, 4], rest: [a, a, a + 2, a + 2], k: [0.4, 0.2, 0.1, 0.07], g: 0.24, drag: 0.91, wind: 0.7 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => { sheet(g, HAIR, pts, { bias: 0.02, fold: HAIR[1], scallop: 0.2, round: 0.3 }); g.curve(HAIR[4], pts[0].map((q, i) => mixp(q, pts[1][i], 0.6)).slice(1, 4), [0.45, 0.25]); }); },
  },
  tails: { // of the coat, down to the calves and lined with gold
    chains: [[-7, 2, 234], [-4.6, 1, 246], [-2.4, 0.4, 256], [0.2, 0, 262]].map(([x, y, a], i) => ({ at: [x, y], n: 6, len: [6.4, 7.4, 7.8, 7.6, 7, 6], rest: [a, a + 3, a + 3, a, a - 5, a - 10], k: [0.32, 0.12, 0.06, 0.04, 0.03, 0.02], g: 0.2, drag: 0.92, wind: 1.3 - i * 0.12 })),
    draw(plate, f, { pts: [a, b, c, d] }) {
      plate.group(INK, (g) => { sheet(g, [D[0], D[0], D[1]], [c, d], { bias: -0.1, scallop: 0.6 }); });
      plate.group(INK, (g) => { sheet(g, A, [a, b, c], { bias: -0.12, fold: A[0], scallop: 1.2 }); g.curve(D[1], a.slice(1), [0.45, 0.45]); g.curve(D[1], c.slice(1), [0.45, 0.45]); });
    },
  },
};
function leg(plate, l, lead) {
  const d = shade(lead, 0.18);
  plate.group(INK, (g) => {
    wholeLeg(g, B, REGENT, l, d - 0.14);
    if (lead) { const n = angle(l.hip, l.knee) - 90, s = angle(l.knee, l.ankle) - 90; g.line(D[1], [polar(l.hip, n, 3), polar(l.knee, n, 2.2), polar(mixp(l.knee, l.ankle, 0.94), s, 1.2)], 0.4); }
  });
  shoe(plate, l, B, 'heel', d + 0.1);
}
function arm(plate, a, k, lead, open) {
  const d = shade(lead, 0.18), n = angle(a.elbow, a.hand);
  plate.group(INK, (g) => fore(g, B, REGENT, a, d + 0.05, 0.3, 0.5));
  plate.group(INK, (g) => {
    upper(g, A, REGENT, a, d, 0.9); fore(g, A, REGENT, a, d, 0.8, 0, 0.74);
    const q = mixp(a.elbow, a.hand, 0.72), m = angle(a.sh, a.elbow); g.line(D[1], [polar(q, n + 90, 4), polar(q, n - 90, 4)], 0.75);
    g.line(A[1], [polar(a.elbow, m + 100, 3), polar(a.elbow, m + 180, 1)], 0.35); if (lead) g.line(A[4], [polar(mixp(a.sh, a.elbow, 0.15), m + 90, 1.8), polar(mixp(a.sh, a.elbow, 0.7), m + 90, 1.6)], [0.55, 0.25]);
  });
  (open ? palm : fist)(plate, a.hand, k, REGENT.hand * 1.2, B, d + 0.2);
}
// What she holds out: an invitation.
function letter(plate, q, a) {
  const f = (x, y) => polar(polar(q, a, x), a + 90, y);
  plate.group(INK, (g) => { g.form(B[0], [f(1, -6), f(1, 6), f(9.4, 6), f(9.4, -6)], { curve: false }); g.line(D[1], [f(9, 5.6), f(4.8, 0), f(9, -5.6)], 0.4); g.line(D[1], [f(1.4, -5.6), f(9, -5.6), f(9, 5.6), f(1.4, 5.6), f(1.4, -5.6)], 0.4); g.dab(LIP, f(5, 0), 2.4, 2.4); });
}

export function draw(plate, p) {
  const b = bones(p, REGENT), { t, len, shR, shL } = b, k = len / 24, w = REGENT.waist, q = 1 - p.tw * 0.2, front = p.front === 'R', open = p.open, head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD);
  if (p.swoosh) swoosh(plate, b, p.swoosh, [A[3], A[4], WHITE]);
  plate.loose('tails', p.hip, b.lean);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false, open); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false, open);
  leg(plate, b.R, false); leg(plate, b.L, true);
  plate.group(INK, (g) => { throat(g, REGENT, b); g.form(SKIN, trunk(REGENT, b, p), { round: 0.3 }); });
  plate.group(INK, (g) => { g.form(CC, [t(-2, len + 1), t(-1.6, 12 * k), t(2, 9 * k), t(5, 12 * k), t(4.4, len + 1), t(1.4, 19.4 * k)], { curve: false, bias: 0.1 }); g.line(CC[0], [t(1.6, 18 * k), t(1.8, 10 * k)], 0.35); g.line(CC[0], [t(-0.6, 15 * k), t(1.8, 13.8 * k), t(4.4, 15 * k)], 0.3); });
  plate.group(INK, (g) => { // the coat: closed at the waist, cut away over the hips
    g.form(A, [add(shR, [-2.4, 0]), add(shR, [0.2, 3.4]), t(-2.8, len + 2.2), t(-1.6, 15 * k), t(1.6, 9.4 * k), t(5.4, 14.6 * k), t(3.4, len + 2), add(shL, [-0.2, 3.4]), add(shL, [2.4, 0]), t(7.2, 16.4 * k), t(6.2, 13 * k), t(w * 0.96, 8 * k), t(w + 1.2, 4 * k), t(w + 2.2, 0.6), t(2.8, 3.4 * k), t(-w - 1.6, -3), t(-w - 2, 0), t(-w * q, 8 * k), t(-5.8 * q, 14 * k)], { round: 0.3, curve: false });
    g.line(D[1], [t(-2.8, len + 2), t(-1.6, 15 * k), t(1.6, 9.6 * k), t(5.4, 14.6 * k), t(3.6, len + 2)], 0.5); g.line(D[1], [t(-w - 1.4, -2.6), t(2.8, 3.6 * k), t(w + 2, 0.8)], 0.45);
    g.curve(A[0], [t(-4.8, 13 * k), t(-2.6, 8 * k), t(-3, 2)], 0.3); g.curve(A[4], [t(6, 16.6 * k), t(5.8, 13.6 * k)], [0.6, 0.3]); for (const y of [7.6, 5.4]) g.dab(D[2], t(2.4, y * k), 1.2, 1.2);
  });
  plate.group(INK, (g) => { g.form(B, [t(-w - 1.4, -0.6), t(2.4, 3 * k), t(w + 1.8, 0.4), t(w + 2.2, -4), t(-w - 2, -4)], { curve: false, bias: 0.05 }); });
  head('veil');
  plate.group(INK, (g) => { g.form(A, [b.head(-3.4, 0.4), b.head(-6.4, 4.6), b.head(-7.4, 0.4), t(-3.8, len + 0.6)], { curve: false, bias: -0.1 }); });
  face(plate, b.head, p.face, FACE, { brow: HAIR[0], lids: A[1] });
  plate.group(INK, (g) => { g.form(A, [t(-3.6, len + 0.4), b.head(-5.6, 2.6), b.head(-3, 1.6), t(-0.6, len)], { curve: false, bias: 0.05 }); g.line(D[1], [b.head(-5.4, 2.4), b.head(-3.2, 1.6), t(-0.8, len)], 0.4); });
  crown(plate, b.head); head('lock');
  plate.group(INK, (g) => { g.ball(D, b.head(-0.8, 3), 1.2); }); plate.group(INK, (g) => g.ball(D, t(0.8, len + 1.2), 1.3));
  if (p.letter) letter(plate, p.hL, p.gL ?? 60);
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true, open && !p.letter); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true, open);
}
const BEHIND = { hR: [-7, 50], eR: 1 }; // the hand behind her back
export const POSES = striker(REGENT, { hip: [-2, 49], sh: [-3, 73], hL: [21, 64], gL: 48, ...BEHIND, fL: [10, 0, 0], fR: [-9, 0, 0], tw: 0.12, open: true }, {
  crouch: { hR: [-8, 24], gL: 30, hL: [19, 38] }, block: { hip: [-4, 47], sh: [-4, 71], hR: [-8, 48], eR: 1, hL: [12, 80], gL: 86 }, blockLow: { hR: [-9, 24], hL: [14, 48], gL: 84 }, blocked: { hip: [-8, 46], sh: [-9, 69], hR: [-12, 46], hL: [7, 79], gL: 92 },
  rise: { hR: [-10, 52], hL: [16, 76], gL: undefined }, peak: { hR: [-10, 52] }, fall: { hL: [20, 78], hR: [-14, 74], eR: 1, gL: undefined }, land: { hR: [-10, 30], gL: undefined },
  lp0: { hip: [-2, 48], sh: [-3, 72], hL: [6, 69], gL: 120, ...BEHIND }, lp1: { hip: [2, 47], sh: [5, 70], head: [1, 0, 0], hL: [48, 71], gL: 8, hR: [-3, 46], eR: 1, fL: [16, 0, 0], tw: 0.5, face: 'set' }, lp2: { hip: [0, 48], sh: [1, 72], hL: [28, 71], gL: 40, ...BEHIND },
  hp0: { hip: [-6, 43], sh: [-8, 66], head: [1, 0, 6], hL: [12, 58], gL: 30, hR: [-14, 64], eR: 1, gR: 80, fL: [12, 0, 0], fR: [-14, 0, 0], tw: 0 },
  hp1: { hip: [0, 42], sh: [0, 65], hL: [8, 56], hR: [6, 64], gR: 80, fL: [18, 0, 0], fR: [-15, 0, 0], tw: 0.6 },
  hp2: { hip: [11, 40], sh: [18, 62], head: [2, 4, 0], hL: [0, 48], eL: 1, gL: 230, hR: [59, 66], eR: -1, gR: 82, fL: [28, 0, 0], fR: [-15, 0, 0], tw: 1, face: 'yell', swoosh: ['aR', 40] },
  hp3: { hip: [6, 41], sh: [11, 64], head: [2, 3, 0], hL: [0, 48], eL: 1, gL: 230, hR: [44, 65], gR: 70, fL: [25, 0, 0], fR: [-14, 0, 0], tw: 0.9 }, hp4: { hL: [14, 58], gL: 20, hR: [12, 56], gR: 40 },
  lk0: { ...BEHIND }, lk1: { hip: [2, 37], sh: [-6, 58], head: [1, 0, 8], hL: [10, 62], gL: 30, hR: [-14, 38], eR: 1, fL: [47, 3, 14], fR: [-7, 0, 0], face: 'set' }, lk2: { ...BEHIND, hL: [14, 62] },
  hk0: { ...BEHIND, hL: [12, 62], fL: [8, 20, -30] }, hk1: { hip: [1, 46], sh: [-6, 69], hL: [10, 60], hR: [-14, 46], eR: 1, fL: [24, 46, 40], fR: [-3, 0, 0] },
  hk2: { hip: [5, 46], sh: [-8, 65], head: [2, 0, 12], hL: [8, 58], gL: 20, hR: [-18, 44], eR: 1, fL: [55, 66, 96], fR: [0, 0, 0], tw: 0, face: 'set', swoosh: ['L', 70] }, hk3: { ...BEHIND, hL: [12, 60], fL: [36, 40, 50] }, hk4: { ...BEHIND },
  alk: { hip: [5, 38], sh: [-6, 60], hR: [-16, 50], eR: 1, fL: [48, 5, -4] }, ahk0: { hR: [-14, 54], eR: 1 }, ahk: { hR: [-22, 56], eR: 1 },
  hurt: { gL: undefined }, hurt2: { gL: undefined }, gut: { gL: undefined }, grabbed: { gL: undefined }, tumble: { gL: undefined }, down: { gL: undefined }, kneel: { gL: undefined }, th0: { gL: 20 }, th1: { gL: undefined }, hold: { gL: undefined }, toss: { gL: undefined, face: 'set' },
  win0: { hip: [0, 46], sh: [0, 70], hL: [16, 62], gL: 60, eL: -1, ...BEHIND, fL: [7, 0, 0], fR: [-5, 0, 0], tw: 0.05, face: 'smile' },
  win1: { hip: [0, 46], sh: [0, 70], head: [0, 0, 9], hL: [21, 78], gL: 74, eL: -1, ...BEHIND, fL: [7, 0, 0], fR: [-5, 0, 0], tw: 0.05, face: 'smile', letter: true },
  win2: { hip: [0, 46], sh: [1, 70], head: [1, -1, -8], hL: [26, 54], gL: 280, eL: -1, ...BEHIND, fL: [7, 0, 0], fR: [-5, 0, 0], tw: 0.1, face: 'smile' }, // down you go
  intro0: { hip: [0, 46], sh: [0, 70], head: [0, 0, 7], hL: [20, 76], gL: 74, eL: -1, ...BEHIND, fL: [6, 0, 0], fR: [-5, 0, 0], tw: 0.05, face: 'smile', letter: true },
  intro1: { hL: [18, 58], gL: 20 },
  fig0: { head: [1, -1, -6], hL: [15, 76], gL: 100, tw: 0.1 }, // are the gloves still perfect
  fig1: { head: [0, 0, 8], hL: [24, 68], gL: 84, face: 'smile' }, // come here
  fig2: { head: [0, 0, 8], hL: [22, 66], gL: 122, face: 'smile' },
}, { // she does not walk, she arrives
  stride: 9, bounce: 0.5, lift: 4, sway: 1.6, roll: 0.8, lean: 0, swing: 0, walk: { tw: 0.15 },
  idle: (a, s, c) => ({ hip: [c * 0.7, s * 0.3 - 0.2], sh: [-c * 0.3, s * 0.8 - 0.3], head: [0, 0, c * 2], hL: [c * 0.8, s * 1.4], gL: 48 + s * 14, hR: [0, s * 0.4] }),
});
export const FIDGET = [['fig0', 46], ['stance', 10], ['fig1', 9], ['fig2', 9], ['fig1', 9], ['fig2', 14]];
export const WIN = [['win1', 60], ['win2', 44], ['win0', 10]], TEMPO = 11;
