// Lola Sable, star of the Rose Theatre. A crimson dance dress with a train that never stops
// moving, long dark waves with a rose in them, gold at the wrists, and very hard heels.
import { A, B, D, HAIR, INK, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, DANCER, bones, face, fist, throat, palm, shade, sheet, shoe, strand, swoosh, swung, trunk, wholeArm, wholeLeg } from './body.js';
import { striker } from './poses.js';

// skin, hair, dress, bodice and gloves, stockings, gold, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const WARM = ['#481818', '#803828', '#b86040', '#e09060', '#f0b888', '#f8e0b8'];
export const PALETTES = [
  set(WARM, ['#140808', '#301410', '#582418', '#884028', '#c87848'], ['#400410', '#880c20', '#c81830', '#f04848', '#f89880'], ['#180818', '#301028', '#501c40', '#803060', '#b86090'], ['#301018', '#603030', '#a86050'], ['#885008', '#e0a828', '#f8f090'], '#587028', '#d01838'),
  set(WARM, ['#201008', '#502810', '#985018', '#d88830', '#f8d070'], ['#101048', '#202898', '#3850d8', '#6890f8', '#b8d8f8'], ['#081820', '#103038', '#205058', '#408088', '#80b8b8'], ['#181838', '#383868', '#6868a8'], ['#606878', '#b0b8c8', '#f8f8f8'], '#306890', '#d83050'),
  set(WARM, ['#080810', '#181828', '#303048', '#505078', '#9090c0'], ['#063018', '#107038', '#20b058', '#60e088', '#c0f8c0'], ['#201808', '#403010', '#705820', '#a88838', '#e0c878'], ['#102818', '#285838', '#589868'], ['#885008', '#e0a828', '#f8f090'], '#286838', '#c82040'),
  set(WARM, ['#280818', '#601030', '#a82050', '#e04880', '#f8a0c0'], ['#201020', '#403048', '#685878', '#a090b0', '#e0d8e8'], ['#200408', '#501018', '#902028', '#c84848', '#f09080'], ['#181018', '#383040', '#686078'], ['#701020', '#d03048', '#f8a0a0'], '#684090', '#e02858'),
];

const FACE = { // a long oval, a proud nose, heavy lids
  skull: [[-4.6, 13.6], [0, 15.6], [4.2, 13.8], [5.1, 10.4], [4.9, 8.6], [6, 6.4], [5.1, 5.6], [4.8, 3.4], [3.8, 0.8], [2.2, -0.5], [0.4, 0.2], [-3.2, 4.4], [-4.9, 9.4]],
  cheek: [[-4.6, 8], [-1.8, 7], [0, 3.4], [1.4, -0.6], [-3, -0.6]], from: [-1.2, 10.6],
  rows: {
    set: ['.........', '.bbbb..bb', 'bb..b.b..', '..ttt..tt', '.kkkk.kkk', '..wii..wk', '.........', '.........', '.....2...', '.....22..', '0........', '...llll..', '..l00ll..', '...lll...'],
    smile: ['.bbbb..bb', 'bb...b.b.', '..tttt.tt', '.ttttt.tt', '.ttttt.tt', 'kkkkk.kkk', 'k.k...k..', '.........', '.....2...', '0....22..', '..l...ll.', '..lwwwwl.', '...lwwl..', '....ll...'],
    yell: ['.........', 'bb.....b.', '.bbbb.bb.', '..ttt.tt.', '.kkkk.kkk', '..wii..wk', '.........', '.........', '.....2...', '0....22..', '...llll..', '..lkkkl..', '..lkkkl..', '...lll...'],
    hurt: ['.........', '....b.b..', '.bbbb.bb.', 'b........', '..ttt.tt.', '.kkkk.kkk', '.........', '.........', '.....2...', '0........', '...lll...', '..lkkkl..', '...lll...', '.........'],
    out: ['.........', '.........', '..bbb..bb', 'bbb..b.b.', '..tttt.tt', '.ttttt.tt', 'kkkkk.kkk', 'k.k...k..', '.....2...', '0....22..', '.........', '...llll..', '..l000l..', '...lll...'],
  },
};
// Parted on the side: the sweep comes round the far cheek and back in under it.
const sweep = (plate, f, sway) => {
  const q = swung(f, sway);
  plate.group(INK, (g) => {
    g.form(HAIR, [q(5.6, 0, 0.8), f(6.2, 5), f(6, 10.4), f(4.2, 13.8), f(0.4, 13.2), f(-2, 10), f(-2.8, 6), q(-4.4, 0.6, 0.5), q(-4.8, -3), q(-8.4, -0.6), q(-8.6, 5.4, 0.5), f(-7.2, 10.6), f(-6.2, 15), f(-2.4, 18.2), f(3, 18.6), f(6.8, 16.4), f(8.6, 11), q(8.8, 5.4, 0.4), q(7.4, 0.6, 0.9)], { round: 0.7 });
    g.curve(HAIR[0], [f(1.2, 17.6), f(-2.6, 15), f(-5, 9)], [0.45, 0.2]); g.curve(HAIR[0], [f(1.2, 17.6), f(5.6, 14.6), f(7, 8)], [0.45, 0.2]);
    g.curve(HAIR[4], [f(2.6, 17.4), f(6.2, 15.4), f(7.8, 11)], [0.6, 0.3]); g.curve(HAIR[4], [f(-0.6, 17.4), f(-3.6, 16), f(-5.4, 12.6)], [0.55, 0.2]); g.curve(HAIR[3], [f(-6.4, 8), q(-7, 3, 0.6)], [0.5, 0.2]);
  });
  plate.group(INK, (g) => { const c = f(-3.8, 11.8); g.ball([A[1], A[2], A[3], A[4]], c, 3, 0.05); g.curve(A[0], [add(c, [-1.6, 0.4]), add(c, [0.2, 1.2]), add(c, [1, -0.4]), add(c, [-0.4, -1])], 0.3); });
};
// Her waves, the train and the open front of the skirt never stop moving.
export const LOOSE = {
  waves: {
    chains: [[-4.6, 13, 214, 7, 4.9], [-2, 12, 236, 6, 5], [-5.6, 10, 226, 6, 4.4]].map(([x, y, a, n, len], i) => ({ at: [x, y], n, len, rest: [a, a + 26, a + 50, a + 34, a + 28, a + 40, a + 52], k: [0.4, 0.2, 0.1, 0.06, 0.04, 0.025, 0.02], g: 0.22, drag: 0.935 - i * 0.01 })),
    draw(plate, f, { pts }) {
      plate.group(INK, (g) => { [[1, 3.9, -0.22], [0, 4.3, 0.02], [2, 2.6, 0.14]].forEach(([i, w, bias]) => strand(g, HAIR, pts[i], (u) => w * (0.62 + 0.42 * Math.sin(u * 2.6 + 0.4)) * Math.sqrt(1.02 - u), { bias, tip: 2.6, lines: [[-0.45, HAIR[1], 0.1, 0.95], [0.1, HAIR[1], 0.3, 1, 0.35], [0.5, HAIR[4], 0.15, 0.65, 0.5]] })); });
    },
  },
  sweep: { chains: [{ at: [-1, 6], n: 2, len: [4, 4], rest: -90, k: [0.34, 0.2], g: 0.04, drag: 0.9 }], draw(plate, f, { sway }) { sweep(plate, f, sway[0]); } },
  train: {
    chains: [[-7.6, 3, 224], [-6.4, 1, 236], [-3.6, 0, 248], [-0.4, 0, 258], [2.8, 0, 266]].map(([x, y, a], i) => ({ at: [x, y], n: 5, len: [6, 7, 7, 6.6, 5.4], rest: [a, a + 4, a + 2, a - 6, a - 16], k: [0.34, 0.12, 0.06, 0.04, 0.03], g: 0.2, drag: 0.915, wind: 1.2 - i * 0.1 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => sheet(g, A, pts, { bias: -0.24, fold: A[0], hem: A[4], scallop: 2.4, round: 0.5 })); },
  },
  skirt: { // at: the leading hip and knee, over which the cloth falls
    chains: [[-8, 1, 254], [-4.4, 0, 262], [-0.6, -1, 268]].map(([x, y, a]) => ({ at: [x, y], n: 4, len: [5, 5.4, 5.2, 4.6], rest: [a, a, a - 3, a - 8], k: [0.36, 0.12, 0.07, 0.05], g: 0.24, drag: 0.905 })),
    draw(plate, f, { pts, at: [hip, knee] }) {
      const over = mixp(hip, knee, 0.56), last = [f(3, 0), mixp(f(3, 0), over, 0.55), over];
      plate.group(INK, (g) => sheet(g, A, [...pts, last], { bias: 0.05, fold: A[1], hem: A[4], scallop: 1.5, top: [f(7.4, -1), f(6.8, 2.4), f(-7, 2.4)] }));
    },
  },
};
function leg(plate, l, lead) {
  const d = shade(lead, 0.16);
  plate.group(INK, (g) => wholeLeg(g, SKIN, DANCER, l, d));
  plate.group(INK, (g) => { const r = DANCER.legU; g.limb(B, l.hip, mixp(l.hip, l.knee, 0.5), [r[0] + 0.4, r[1].map((q) => q + 0.4), r[1].map((q) => q + 0.2)], d - 0.1); }); // dance shorts
  shoe(plate, l, [A[0], A[1], A[2], A[3], A[4]], 'heel', d);
  plate.group(INK, (g) => { const n = angle(l.knee, l.ankle), q = mixp(l.knee, l.ankle, 0.92); g.limb(D, polar(q, n + 90, 1.8), polar(q, n - 90, 1.8), [0.9]); });
}
function arm(plate, a, k, lead, open) {
  const d = shade(lead, 0.16);
  plate.group(INK, (g) => wholeArm(g, SKIN, DANCER, a, d));
  plate.group(INK, (g) => { const n = angle(a.elbow, a.hand); for (const q of [0.72, 0.84]) { const c = mixp(a.elbow, a.hand, q); g.limb(D, polar(c, n + 90, 1.7), polar(c, n - 90, 1.7), [0.75], d); } });
  (open ? palm : fist)(plate, a.hand, k, DANCER.hand, SKIN, d);
}

export function draw(plate, p) {
  const b = bones(p, DANCER), { t, len } = b, k = len / 24, front = p.front === 'R', open = p.open, head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD);
  if (p.swoosh) swoosh(plate, b, p.swoosh, [A[3], A[4], WHITE]);
  head('waves');
  plate.loose('train', p.hip, b.lean);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false, open); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false, open);
  leg(plate, b.R, false); leg(plate, b.L, true);
  plate.group(INK, (g) => { // shoulders bare, then the bodice
    throat(g, DANCER, b); g.form(SKIN, trunk(DANCER, b, p), { round: 0.3 });
    g.curve(SKIN[2], [t(-2, len), t(1, len - 1.4), t(5, len - 0.2)], 0.3);
  });
  plate.group(INK, (g) => {
    const w = DANCER.waist, q = 1 - p.tw * 0.2;
    g.form(A, [t(-w - 2.4, -4), t(-w * q, 8 * k), t(-6 * q, 14 * k), t(-6.2 * q, 18 * k), t(-2, 18.6 * k), t(1.4, 17 * k), t(4, 19 * k), t(6.8, 18 * k), t(7.2, 16 * k), t(6.2, 13 * k), t(w * 0.92, 8 * k), t(w + 2.2, -1), t(w + 2.4, -4)], { bias: 0.02, round: 0.3 });
    g.curve(A[1], [t(-5.4, 13.4 * k), t(0.6, 12.6 * k), t(6, 13.4 * k)], 0.35); g.curve(A[1], [t(1.4, 17 * k), t(1, 9 * k), t(1.6, 2)], 0.3); g.curve(A[4], [t(4.6, 17 * k), t(4.8, 14.6 * k)], [0.7, 0.3]);
  });
  plate.loose('skirt', p.hip, b.lean, [b.L.hip, b.L.knee]);
  plate.group(INK, (g) => { g.limb(D, t(-6, 2), t(6, 2), [1]); g.ball(D, t(4, 2), 1.7); });
  face(plate, b.head, p.face, FACE, { brow: HAIR[0], lids: B[3] }); head('sweep');
  plate.group(INK, (g) => g.ball(D, b.head(-2.6, 3.8), 1.5));
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true, open); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true, open);
}
export const POSES = striker(DANCER, { hip: [-2, 48], sh: [-2, 72], head: [0, 0, 4], hL: [21, 64], hR: [-12, 93], eR: 1, gR: 70, fL: [11, 0, 0], fR: [-9, 0, 0], tw: 0.12, open: true }, {
  stance: { hL: [21, 71], gL: 62, hR: [-13, 50], eR: -1, gR: undefined },
  lp1: { hL: [47, 71], hR: [-18, 62] },
  hp0: { hip: [-6, 42], sh: [-7, 66], hL: [13, 60], hR: [-23, 62], tw: 0 },
  hp1: { hip: [0, 41], sh: [0, 65], hL: [16, 60], hR: [-20, 74], tw: 0.2 },
  hp2: { hip: [9, 38], sh: [15, 60], hL: [55, 66], hR: [-20, 72], fL: [28, 0, 0], fR: [-17, 0, 0], tw: 0.9, eL: -1, front: 'L' },
  hp3: { hip: [6, 39], sh: [11, 61], hL: [42, 64], hR: [-16, 68], tw: 0.7, front: 'L' },
  hp4: { hip: [0, 42], sh: [4, 66], hL: [25, 68], hR: [-14, 66], tw: 0.4 },
  lk1: { hip: [2, 28], sh: [-8, 47], hL: [8, 58], hR: [-28, 40], fL: [50, 3, 8], fR: [-6, 0, 0] },
  lk2: { hip: [-1, 36], sh: [-4, 58], fL: [26, 4, 6] },
  hk1: { hip: [1, 45], sh: [-6, 67], fL: [20, 46, 30], hR: [-22, 72] },
  hk2: { hip: [6, 46], sh: [-7, 63], head: [2, 0, 10], hL: [6, 58], hR: [-28, 70], fL: [50, 76, 104], fR: [0, 0, 0], swoosh: ['L', 78] },
  hk3: { hip: [4, 45], sh: [-5, 65], fL: [36, 42, 50], hR: [-24, 68] },
  alk: { hip: [2, 38], sh: [-6, 60], fL: [48, 5, -4] },
  ahk: { fL: [53, 38, 66], hR: [-26, 72] },
  win0: { hip: [0, 46], sh: [0, 70], hL: [10, 51], hR: [-11, 50], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-5, 0, 0], tw: 0.1, face: 'smile' },
  win1: { hip: [1, 46], sh: [-1, 70], head: [0, 0, 6], hL: [23, 84], gL: 72, hR: [-14, 49], eL: -1, eR: -1, fL: [9, 0, 0], fR: [-5, 0, 0], tw: 0.1, face: 'smile' },
  intro0: { hip: [0, 46], sh: [0, 70], hL: [10, 51], hR: [-11, 50], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-5, 0, 0], tw: 0.1, face: 'smile' },
  win2: { hip: [-3, 40], sh: [5, 62], head: [2, -2, -14], hL: [32, 66], hR: [-24, 64], eL: -1, eR: 1, fL: [13, 0, 0], fR: [-9, 0, 0], tw: 0.3, face: 'smile', open: true }, // the curtain call
  fig0: { hip: [-1, 45], sh: [-1, 69], head: [0, 0, 8], hL: [10, 51], eL: 1, hR: [-13, 80], eR: 1, gR: 60, fL: [9, 0, 0], fR: [-7, 0, 0], tw: 0.1, face: 'smile' }, // a hand under her hair
  fig1: { hip: [1, 45], sh: [-2, 69], head: [0, 0, 15], hL: [11, 51], eL: 1, hR: [-22, 80], eR: 1, gR: 110, fL: [9, 0, 0], fR: [-7, 0, 0], tw: 0, face: 'smile' },
  fig2: { hip: [2, 45], sh: [1, 69], head: [1, 0, -6], hL: [12, 51], eL: 1, hR: [-24, 58], eR: 1, gR: 215, fL: [9, 0, 0], fR: [-7, 0, 0], tw: 0.1, face: 'smile' },
}, { // a hand on the hip, the other raised and turning, as before the first beat
  stride: 11, bounce: 1.4, lift: 7, sway: 2.2, roll: 1.2, walk: { tw: 0.2 },
  idle: (a, s, c) => ({ hip: [c * 1.6, s * 0.4 - 0.2], sh: [-c * 0.7, s * 0.9 - 0.3], head: [0, 0, c * 3], hL: [c * 1.2, s * 2], gL: 62 + s * 14, hR: [-c * 0.4, s * 0.5] }),
});
export const FIDGET = [['fig0', 14], ['fig1', 9], ['fig2', 26], ['win0', 16]];
export const WIN = [['win1', 44], ['win2', 40], ['win0', 8]], TEMPO = 8;
