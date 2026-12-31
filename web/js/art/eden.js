// Eden Ash, who rode into town to find her brother and has not left. His old riding jacket, grey jeans, boots,
// torn gloves, and ash-blonde hair in one long plait.
import { A, B, CC, D, HAIR, INK, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, RIDER, bones, calf, ear, face, fist, fore, locks, neck, shade, shoe, strand, swoosh, swung, trunk, wholeLeg, upper } from './body.js';
import { striker } from './poses.js';

// skin, hair, five tones of A and of B, three of C and of D, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const FRESH = ['#502824', '#945848', '#c88c70', '#ecbc98', '#f8dcc0', '#f8f0e0'];
export const PALETTES = [
  set(FRESH, ['#40301c', '#786038', '#b49858', '#e0cc88', '#f8f0c8'], ['#1c0a0c', '#40181a', '#702c28', '#a44c3c', '#d88c6c'], ['#0c121c', '#1c2838', '#344860', '#54708c', '#90a8bc'], ['#685c50', '#b8a890', '#f0e8d8'], ['#404858', '#98a0ac', '#f0f0f4'], '#407050', '#c85058'),
  set(FRESH, ['#180c08', '#381c10', '#603420', '#905838', '#d09868'], ['#080c0c', '#1a2220', '#303e3a', '#506460', '#8aa09a'], ['#141210', '#2c2824', '#484238', '#6c6454', '#a09680'], ['#402020', '#905050', '#e0a0a0'], ['#483c28', '#a08c60', '#f0e4b8'], '#3c78a8', '#c04850'),
  set(FRESH, ['#380c0c', '#701c14', '#b04028', '#e07848', '#f8c090'], ['#0c0c14', '#1c1c2a', '#323248', '#505070', '#8c8cb0'], ['#0a0a0c', '#1a1a1e', '#2e2e34', '#4a4a54', '#80808c'], ['#404858', '#9098a8', '#e0e4ec'], ['#404858', '#98a0ac', '#f0f0f4'], '#587830', '#c84858'),
  set(FRESH, ['#0c0c14', '#1e1e2e', '#38384e', '#5c5c78', '#9c9cb8'], ['#281c08', '#543c14', '#8c6828', '#c09848', '#ecd490'], ['#10141c', '#202a38', '#38485c', '#586c84', '#90a4b8'], ['#282828', '#606060', '#a8a8a8'], ['#404858', '#98a0ac', '#f0f0f4'], '#705030', '#c04860'),
];

const FACE = { // a heart, with wide green eyes and a short nose
  skull: [[-5, 13.2], [0, 15.4], [4.7, 13.4], [5.7, 9.8], [5.4, 7.4], [5.9, 5.8], [5, 4.6], [4.2, 2.6], [2.6, 0.6], [1.2, 0], [-0.8, 1.2], [-4, 4.8], [-5.3, 9]],
  cheek: [[-4.8, 7.6], [-2.8, 6.4], [-1, 3.4], [0.8, 0.4], [-4, 0.4]], from: [-1, 10.4],
  rows: {
    set: ['.bbb...bb', 'b...b....', '.........', '.kkkk.kkk', 'k.eii..ei', '..eii..ei', '..kk....k', '.........', '.....2...', '.........', '...lll...', '..l000l..', '...ll....'],
    smile: ['.bbb...bb', 'b...b....', '.........', '.kkkk.kkk', 'k.eii..ei', '..eii..ei', '..kk....k', '.........', '.....2...', '......0..', '..llll...', '...000...', '...ll....'],
    yell: ['b.......b', '.bbb.bbb.', '.........', '.kkkk.kkk', '..eii..ei', '..eii..ei', '.........', '.........', '.....2...', '...lll...', '..lwwwl..', '..lkkkl..', '...lll...'],
    hurt: ['.........', '...bb.bb.', '.bb.....b', '.........', '.........', '.kkkk.kkk', '.........', '.........', '.....2...', '...lll...', '..lkkkl..', '...lll...', '.........'],
    out: ['.........', '.bbb..bbb', '.........', '.........', 'k........', '.kkkk.kkk', '.........', '.........', '.....2...', '.........', '...lll...', '...000...', '....l....'],
  },
};
// Parted, pushed behind the ear, and never quite tidy.
const cap = (plate, f, sway) => {
  const q = swung(f, sway);
  plate.group(INK, (g) => {
    g.form(HAIR, [f(6, 10.6), f(6.4, 13.4), f(4.8, 16.2), f(1.4, 17.5), f(-3, 16.9), f(-6.2, 13.6), f(-6.6, 9), f(-5.4, 5), f(-3.6, 3.6), f(-3.2, 7.4), f(-2.8, 10.6), f(-0.6, 13.6), f(2.6, 14.6), f(4.6, 13)], { round: 0.8 });
    g.curve(HAIR[4], [f(5, 15), f(1.6, 16.4), f(-2.6, 15.4)], [0.6, 0.3]); g.curve(HAIR[1], [f(2.8, 14.6), f(-0.6, 15), f(-4.6, 12.6)], [0.4, 0.25]); g.curve(HAIR[1], [f(-2.6, 11), f(-4.6, 9.4), f(-5.6, 6.6)], [0.45, 0.25]);
  });
  plate.group(INK, (g) => locks(g, HAIR, [[[f(2.6, 15.2), q(5.4, 14, 0.3), q(6.6, 11, 0.8), q(6.8, 7.4, 1.2)], 0.95, 0.12]]));
};
export const LOOSE = {
  plait: { // over the shoulder, down to the belt
    chains: [{ at: [-3.6, 4], n: 8, len: [3.4, 3.8, 3.8, 3.8, 3.8, 3.6, 3.4, 3], rest: [262, 276, 278, 276, 274, 272, 270, 270], k: [0.4, 0.2, 0.1, 0.06, 0.04, 0.03, 0.025, 0.02], g: 0.28, drag: 0.93, wind: 0.8 }],
    draw(plate, f, { pts: [q] }) {
      for (let i = 0; i + 1 < q.length; i++) plate.group(INK, (g) => { const a = q[i], b = q[i + 1], n = angle(a, b), c = mixp(a, b, 0.5), w = 2.5 - i * 0.12, s = i % 2 ? 1 : -1; g.form(HAIR, [polar(a, n + 90, w * 0.7), polar(c, n + 90, w), polar(b, n + 90 * s, w * 0.5), polar(b, n, 1), polar(c, n - 90, w), polar(a, n - 90, w * 0.7)], { bias: s * 0.08 }); g.line(HAIR[1], [polar(a, n + 90 * s, w * 0.8), polar(b, n - 90 * s, w * 0.5)], 0.35); g.line(HAIR[4], [polar(c, n + 90, w * 0.5), c], 0.4); });
      plate.group(INK, (g) => { const e = q[q.length - 1]; g.ball([B[0], B[1], B[2]], e, 1.3); strand(g, HAIR, [e, add(e, [-0.6, -2]), add(e, [-0.8, -4])], (u) => 1.4 * (1 - u * 0.6), { tip: 1 }); });
    },
  },
  cap: { chains: [{ at: [-1, 15], n: 2, len: [3, 3], rest: [140, 150], k: [0.32, 0.2], g: 0.03, drag: 0.9, wind: 0.8 }], draw(plate, f, { sway }) { cap(plate, f, sway[0]); } },
  jacket: { // at: shoulders and collar
    chains: [[-7.4, 11], [-3.4, 11], [6.4, 11], [8.4, 11]].map(([x, y], i) => ({ at: [x, y], n: 2, len: [3, 3], rest: i < 2 ? -98 : -86, k: [0.3, 0.12], g: 0.22, drag: 0.88, wind: 0.8 })),
    draw(plate, f, { pts: [a, b, c, d], at }) {
      plate.group(INK, (g) => { g.form(A, [at[0], at[1], at[2], at[3], ...b, ...a.slice().reverse()], { bias: -0.06 }); g.curve(D[1], [at[2], at[3], ...b], 0.35); g.line(A[1], [a[2], b[2]], 0.6); });
      plate.group(INK, (g) => { g.form(A, [at[4], at[5], at[6], at[7], ...c, ...d.slice().reverse()], { bias: 0.06 }); g.curve(D[1], [at[6], at[7], ...c], 0.35); g.line(A[1], [c[2], d[2]], 0.6); });
    },
  },
};
const BOOT = [INK, A[0], A[1], A[2], A[3]];
function leg(plate, l, lead) {
  const d = shade(lead, 0.2);
  plate.group(INK, (g) => {
    wholeLeg(g, B, RIDER, l, d + 0.02);
    const n = angle(l.hip, l.knee), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w);
    if (lead) { g.line(B[4], [a(0.2, -2.6), a(0.7, -2.4)], [0.6, 0.25]); g.line(B[1], [a(0.1, 1.4), a(0.5, 2), a(0.94, 1.4)], 0.3); }
    g.line(B[0], [a(0.95, -3.6), a(0.86, 0)], 0.3);
  });
  plate.group(INK, (g) => { calf(g, BOOT, RIDER, l, d, 1.1, 0.46, 1); const n = angle(l.knee, l.ankle); for (const u of [0.52, 0.76]) g.line(u < 0.6 ? A[3] : D[1], [polar(mixp(l.knee, l.ankle, u), n + 90, 5), polar(mixp(l.knee, l.ankle, u), n - 90, 5)], 0.5); });
  shoe(plate, l, BOOT, 'boot', d + 0.05);
}
function arm(plate, a, k, lead) {
  const d = shade(lead, 0.18);
  plate.group(INK, (g) => fore(g, SKIN, RIDER, a, d));
  plate.group(INK, (g) => { fore(g, BOOT, RIDER, a, d, 0.5, 0.72); });
  plate.group(INK, (g) => {
    upper(g, A, RIDER, a, d, 1.1); fore(g, A, RIDER, a, d, 1.1, 0, 0.36);
    const n = angle(a.elbow, a.hand), q = mixp(a.elbow, a.hand, 0.36); g.line(A[3], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.6);
    const m = angle(a.sh, a.elbow); g.line(A[1], [polar(a.elbow, m + 100, 3), polar(a.elbow, m + 180, 1)], 0.35); if (lead) g.line(A[4], [polar(mixp(a.sh, a.elbow, 0.15), m + 90, 2.4), polar(mixp(a.sh, a.elbow, 0.7), m + 90, 2)], [0.5, 0.2]);
  });
  fist(plate, a.hand, k, RIDER.hand * 1.08, BOOT, d + 0.2);
}

export function draw(plate, p) {
  const b = bones(p, RIDER), { t, len, shR, shL } = b, k = len / 24, front = p.front === 'R', head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD), q = 1 - p.tw * 0.2, w = RIDER.waist;
  if (p.swoosh) swoosh(plate, b, p.swoosh, [B[3], B[4], WHITE]);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false);
  leg(plate, b.R, false); leg(plate, b.L, true);
  neck(plate, RIDER, b);
  plate.group(INK, (g) => {
    g.form(SKIN, trunk(RIDER, b, p), { round: 0.3 });
  });
  plate.group(INK, (g) => { // belt
    g.form(B, [t(-w - 1.6, 2), t(w + 1.6, 2.2), t(w + 2.4, -4), t(-w - 2.4, -4)], { curve: false, bias: 0.05 }); g.line(A[0], [t(-7, 0.6), t(7, 0.7)], 0.9); g.dab(D[1], t(3.2, 0.7), 2.2, 2);
  });
  plate.group(INK, (g) => { // a cream shirt, tucked in on one side
    g.form(CC, [t(-w - 1.4, 1.4), t(-w * q, 8 * k), t(-5.9 * q, 15 * k), t(-5.4 * q, 19 * k), t(-2.4, 21.6 * k), t(0.4, 20 * k), t(3, 21.6 * k), t(6.6, 18.4 * k), t(6.9, 14.4 * k), t(w * 0.95, 8 * k), t(w + 1.8, 2.4)], { bias: 0.1, round: 0.6 });
    g.curve(CC[1], [t(-1.4, 13.2 * k), t(2, 12.2 * k), t(5.6, 12.8 * k)], 0.4); g.line(CC[1], [t(-3.4, 9 * k), t(0.4, 5 * k)], [0.5, 0.2]); g.line(CC[1], [t(4.4, 9 * k), t(2.4, 4 * k)], [0.45, 0.2]);
  });
  plate.loose('jacket', p.hip, b.lean, [add(shR, [-2.6, 0.4]), add(shR, [0.2, 3.6]), t(-2.2, len + 2), t(-2.8, 17 * k), add(shL, [2.6, 0.4]), add(shL, [-0.2, 3.6]), t(3, len + 2), t(6.2, 17.6 * k)]);
  plate.group(INK, (g) => { g.form(A, [t(-4, len + 1), t(-3.8, len + 4.6), t(-1.4, len + 4.4), t(-0.6, len + 1)], { curve: false }); g.form(A, [t(4.8, len + 1), t(4.4, len + 4), t(2.8, len + 3.8), t(2.2, len + 0.6)], { curve: false }); });
  head('plait');
  face(plate, b.head, p.face, FACE, { brow: HAIR[1], bias: 0.24 }); ear(plate, b.head); head('cap');
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true);
}
export const POSES = striker(RIDER, { hip: [-3, 42], sh: [0, 66], head: [1, 0, 1], hL: [19, 64], hR: [9, 66], fL: [15, 0, 0], fR: [-16, 0, 0], tw: 0.4 }, {
  lp1: { hL: [46, 67] },
  hp0: { hip: [-6, 38], sh: [-5, 61], hL: [16, 62], hR: [-16, 48], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0 },
  hp1: { hip: [0, 37], sh: [3, 60], hL: [14, 60], hR: [2, 50], fL: [22, 0, 0], fR: [-17, 0, 0], tw: 0.5 },
  hp2: { hip: [11, 36], sh: [18, 58], head: [4, 4, 0], hL: [10, 68], hR: [56, 57], fL: [32, 0, 0], fR: [-17, 0, 0], tw: 1, eR: -1, face: 'yell', swoosh: ['aR', 34] },
  hp3: { hip: [8, 37], sh: [14, 59], head: [3, 3, 0], hL: [12, 63], hR: [44, 55], fL: [30, 0, 0], tw: 0.9 },
  lk1: { hip: [3, 35], sh: [-5, 56], hL: [13, 64], hR: [-6, 46], fL: [44, 3, 12] },
  hk2: { hip: [10, 44], sh: [-5, 60], hL: [10, 64], hR: [-20, 50], fL: [58, 48, 82], swoosh: ['L', 64] },
  alk: { hip: [2, 38], fL: [44, 5, -4] },
  win0: { hip: [0, 46], sh: [0, 70], head: [1, -1, -6], hL: [14, 63], hR: [6, 60], eL: -1, eR: -1, fL: [7, 0, 0], fR: [-6, 0, 0], tw: 0.15 },
  win1: { hip: [0, 46], sh: [0, 71], head: [0, 0, 6], hL: [14, 88], hR: [-11, 50], eL: -1, eR: -1, fL: [8, 0, 0], fR: [-7, 0, 0], tw: 0, face: 'smile' }, // a short salute
  intro0: { hip: [0, 46], sh: [0, 70], head: [1, -1, -6], hL: [15, 62], hR: [8, 59], eL: -1, eR: -1, fL: [7, 0, 0], fR: [-6, 0, 0], tw: 0.15 },
  win2: { hip: [0, 46], sh: [0, 70], head: [0, 0, 3], hL: [10, 51], hR: [-11, 50], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-7, 0, 0], tw: 0.05, face: 'smile' },
}, { // guard high, eyes on you, and nothing wasted
  stride: 10, bounce: 1.4, lift: 6, lean: 0.8, swing: 0.2,
  idle: (a, s, c) => ({ hip: [c * 0.6, s * 0.5 - 0.3], sh: [c * 0.3, s * 1.3 - 0.4], hL: [c * 1, s * 1.7], hR: [-c * 1, s * 1.3] }),
});
// She pulls her gloves tight, one and then the other, and is ready.
POSES.fig0 = { ...POSES.stance, hL: [15, 67], hR: [9, 65], head: [1, 0, -6], tw: 0.25 };
POSES.fig1 = { ...POSES.stance, hL: [17, 63], hR: [13, 64], head: [1, 0, -8], tw: 0.25 };
export const FIDGET = [['fig0', 14], ['fig1', 9], ['fig0', 7], ['fig1', 9], ['fig0', 10], ['stance', 8]];
export const WIN = [['win0', 18], ['win1', 26], ['win2', 44]], TEMPO = 6;
