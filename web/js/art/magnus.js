// Magnus Hale, who forged the gates of the Midnight House. A bodybuilder's frame, bare to the waist but for a
// harness, iron gauntlets of his own making, a beard kept short, and hair drawn back in ropes.
import { A, B, CC, D, HAIR, INK, LIP, PEN, SKIN, WHITE, add, angle, frame, mixp, polar } from './rig.js';
import { HEAD, GIANT, bones, calf, chest, ear, face, fore, muscle, throat, shade, sheet, shoe, stand, strand, swoosh, thigh, trunk, upper } from './body.js';
import { cycles, tall, upright } from './poses.js';

// skin, hair, five tones of A and of B, three of C and of D, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const EARTH = ['#180a08', '#3c1c14', '#683420', '#945030', '#b87448', '#dca074'];
export const PALETTES = [
  set(EARTH, ['#060608', '#141218', '#282430', '#484250', '#807a88'], ['#14181c', '#343c44', '#5c6870', '#90a0a4', '#d8e4e4'], ['#100a08', '#281a12', '#483020', '#705034', '#a88058'], ['#12161a', '#283030', '#465048'], ['#483010', '#987030', '#e0c078'], '#c08828', '#8c4038'),
  set(EARTH, ['#101014', '#2c2c34', '#505058', '#80808c', '#c0c0cc'], ['#201408', '#4c3010', '#806020', '#b89440', '#f0dc90'], ['#0c0c10', '#1c1c26', '#34343e', '#565664', '#8c8c9c'], ['#200c10', '#441820', '#783038'], ['#404448', '#9098a0', '#e8ecf0'], '#788840', '#8c4038'),
  set(EARTH, ['#180808', '#38100c', '#682014', '#a04024', '#d88858'], ['#080c18', '#1c2840', '#384c70', '#6480a8', '#b0cce8'], ['#0c1010', '#1c2624', '#304440', '#4c6860', '#80a498'], ['#181814', '#34342c', '#585848'], ['#403010', '#907028', '#e0c070'], '#5888a8', '#8c4038'),
  set(EARTH, ['#201808', '#483810', '#7c6424', '#b89c48', '#f0e098'], ['#18081c', '#3c1844', '#683070', '#9c58a4', '#e0a8e0'], ['#140c08', '#302014', '#503828', '#785840', '#ac8c6c'], ['#101420', '#242c44', '#404c70'], ['#482010', '#a04820', '#f0a068'], '#a05030', '#8c4038'),
];

const STANCE = {
  hip: [-3, 38], sh: [2, 63], head: [0, 0], hL: [27, 60], hR: [-24, 43], fL: [17, 0, 0], fR: [-18, 0, 0],
  tw: 0.15, face: 'set',
};
const P = (o) => ({ ...STANCE, ...o });


function leg(plate, l, lead) {
  const d = shade(lead, 0.18);
  plate.group(INK, (g) => { calf(g, CC, GIANT, l, d, 0.4); });
  plate.group(INK, (g) => {
    thigh(g, CC, GIANT, l, d, 0.4); calf(g, CC, GIANT, l, d, 0.4, 0, 0.3); const n = angle(l.hip, l.knee), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w);
    g.line(CC[0], [a(0.95, -6), a(0.84, 0)], 0.35); g.line(CC[0], [a(0.1, -7), a(0.3, 1)], 0.35); g.line(CC[0], [a(0.9, 5.4), a(0.99, 1)], 0.35);
  });
  shoe(plate, l, B, 'boot', d + 0.05);
  plate.group(INK, (g) => { calf(g, B, GIANT, l, d + 0.05, 1.2, 0.5, 1); const n = angle(l.knee, l.ankle); for (const q of [0.56, 0.72, 0.88]) g.line(D[q < 0.6 ? 1 : 0], [polar(mixp(l.knee, l.ankle, q), n + 90, 9), polar(mixp(l.knee, l.ankle, q), n - 90, 9)], 0.5); });
}
function arm(plate, a, lead) {
  const d = shade(lead, 0.16), n = angle(a.elbow, a.hand), f = frame(a.hand, n, 1.18), q = (u) => mixp(a.elbow, a.hand, u);
  plate.group(INK, (g) => { upper(g, SKIN, GIANT, a, d); fore(g, SKIN, GIANT, a, d, 0, 0, 0.3); muscle(g, GIANT, a, d); const m = angle(a.sh, a.elbow); g.dab(SKIN[5], polar(mixp(a.sh, a.elbow, 0.12), m + 100, 3.2), 1.4, 0.8); g.curve(SKIN[2], [polar(mixp(a.sh, a.elbow, 0.5), m + 80, 3), polar(mixp(a.sh, a.elbow, 0.72), m + 90, 4.4), polar(mixp(a.sh, a.elbow, 0.94), m + 80, 3)], 0.3); });
  plate.group(INK, (g) => { // iron, in three plates
    fore(g, A, GIANT, a, d + 0.04, 1, 0.2, 0.96);
    for (const u of [0.42, 0.66]) { g.line(A[0], [polar(q(u), n + 90, 7), polar(q(u), n - 90, 7)], 0.5); g.line(A[4], [polar(q(u + 0.04), n + 90, 6), polar(q(u + 0.04), n - 20, 1)], 0.4); }
    g.line(A[4], [polar(q(0.28), n + 90, 3.6), polar(q(0.94), n + 90, 2.8)], [0.6, 0.4]); for (const u of [0.31, 0.54, 0.8]) g.dab(D[2], polar(q(u), n + 40, 1.6), 1, 1);
  });
  plate.group(INK, (g) => { // the rim at the elbow
    g.limb(A, polar(q(0.22), n + 90, 6.4), polar(q(0.22), n - 90, 6.4), [1.5], d + 0.1);
  });
  plate.group(INK, (g) => {
    g.form(A, [f(-4, 4.4), f(2, 5.6), f(5.8, 3.8), f(5.8, -2.8), f(2.4, -5), f(-4, -3.8)], { bias: d + 0.08 });
    for (const y of [2.4, 0, -2.2]) g.line(A[1], [f(3, y), f(6, y)], 0.3); g.line(A[1], [f(-1, -0.8), f(3, -1.6), f(3.6, -4)], 0.4);
  });
}
// Ropes of hair, drawn back from the brow and tied; the ends swing behind him.
const crown = (plate, f) => {
  plate.group(INK, (g) => {
    g.form([HAIR[0], HAIR[1], HAIR[2]], [f(6.6, 11.8), f(6.4, 14.8), f(3, 17.6), f(-2.4, 17.6), f(-6.6, 14.6), f(-7, 9.6), f(-4.4, 6), f(-3.4, 9.6), f(-2, 12.6), f(2, 13.8)], { round: 0.7 });
    for (const [x, y, u, v] of [[5.2, 13, 2.4, 17], [2.8, 13.8, -0.8, 17.4], [0.2, 13.6, -4, 16.4], [-2, 12.4, -6.2, 14], [-3, 9.8, -6.6, 11]]) { g.line(HAIR[0], [f(x, y), f(u, v)], 0.35); g.line(HAIR[3], [f(x - 0.9, y + 0.6), f(u + 1.4, v - 1)], [0.45, 0.2]); }
  });
};
export const LOOSE = {
  mane: {
    chains: [[-6, 14.4, 206], [-6.6, 12.4, 222], [-6, 9.6, 236], [-4.8, 7, 246]].map(([x, y, a], i) => ({ at: [x, y], n: 5, len: [3.6, 3.8, 3.8, 3.6, 3.4], rest: [a, a + 14, a + 20, a + 16, a + 12], k: [0.36, 0.17, 0.09, 0.06, 0.05], g: 0.26, drag: 0.915, wind: 0.8 - i * 0.12 })),
    draw(plate, f, { pts }) { for (const i of [3, 2, 1, 0]) plate.group(INK, (g) => { strand(g, [HAIR[0], HAIR[1], HAIR[2]], pts[i], () => 1.5, { bias: -0.05, tip: 0.8 }); for (let k = 1; k < pts[i].length; k++) g.dab(HAIR[3], mixp(pts[i][k - 1], pts[i][k], 0.5), 1.1, 0.8); g.dab(D[1], pts[i][pts[i].length - 1], 1.6, 1.4); }); },
  },
  lock: { // one of them has got away
    chains: [{ at: [-3.2, 9.6], n: 4, len: [3, 3, 2.8, 2.6], rest: [262, 268, 268, 268], k: [0.3, 0.13, 0.08, 0.05], g: 0.3, drag: 0.91, wind: 0.6 }],
    draw(plate, f, { pts: [q] }) { plate.group(INK, (g) => { strand(g, [HAIR[0], HAIR[1], HAIR[2]], q, () => 1.25, { bias: 0.1, tip: 0.6 }); for (let k = 1; k < q.length; k++) g.dab(HAIR[3], mixp(q[k - 1], q[k], 0.5), 1, 0.7); }); },
  },
  kilt: {
    chains: [[-9.4, -97, 0.16], [-4.4, -93, 0.1], [0.8, -88, 0.1], [6, -83, 0.1], [10.6, -78, 0.16]].map(([x, a, k]) => ({ at: [x, 0.4], n: 3, len: [5, 5, 4.6], rest: a, k: [0.4, k, k * 0.7], g: 0.3, drag: 0.88, wind: 0.6 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => sheet(g, B, pts, { hem: D[1], scallop: 0.8 })); },
  },
};
const FACE = { // square on: a broad brow, wide cheekbones, a strong flat nose
  skull: [[-5.8, 13.4], [0, 15.6], [5.8, 13.6], [6.8, 10], [6.8, 5.6], [6, 1.4], [3.2, -1.4], [0.4, -1.4], [-3.8, 2.4], [-5.9, 7]],
  cheek: [[-5.4, 9], [-3.4, 7], [-2, 3.8], [0, -1], [-5, 0]], from: [-1.4, 10.6],
  rows: {
    set: ['bbbb...bbbb', '..bbb.bbb..', '...........', '.kkkk.kkkk.', '..eik..eik.', '...........', '.....3.....', '....333....', '....1221...'],
    smile: ['.bbb...bbb.', 'bb.bb.bb.bb', '...........', '.kkkk.kkkk.', '..iik..iik.', '...........', '.....3.....', '....333....', '....1221...'],
    yell: ['bb.......bb', '.bbb...bbb.', '..bbb.bbb..', '.kkkk.kkkk.', '..eik..eik.', '...........', '.....3.....', '....333....', '...112211..'],
    hurt: ['...bb.bb...', '.bbbb.bbbb.', 'bb.......bb', '...........', '.kkkk.kkkk.', '...........', '.....3.....', '....333....', '....1221...'],
    out: ['...........', '.bbb...bbb.', 'bb.bb.bb.bb', '...........', '.kkkk.kkkk.', '...........', '.....3.....', '....333....', '....1221...'],
  },
};
// The beard is trimmed close along the jaw, and the mouth in it says little.
const beard = (mood) => (g, F) => {
  g.form(HAIR[1], [F(-3.9, 7.6), F(-3, 4.4), F(-1.4, 3.4), F(0.6, 2.9), F(3.2, 3.3), F(5.6, 3), F(6.4, 5.2), F(7.4, 5), F(6.4, 0.4), F(3.4, -2), F(0, -2), F(-4.4, 1.6), F(-5.4, 7)], { inside: true, curve: false });
  g.curve(HAIR[2], [F(5.8, 2), F(4.4, -0.2), F(2, -1.2)], [0.5, 0.3]);
  if (mood === 'yell' || mood === 'hurt') { g.form(PEN, [F(1, 2.2), F(5, 2.4), F(4.4, 0), F(1.6, -0.1)], { inside: true, curve: false }); if (mood === 'yell') g.line(SKIN[5], [F(1.5, 1.7), F(4.6, 1.9)], 0.45); } else { g.line(LIP, [F(1, 1.4), F(4.8, 1.5)], 0.75); g.line(PEN, [F(1, 1.7), F(4.9, mood === 'smile' ? 2.2 : 1.8)], 0.35); }
};
export function draw(plate, p) {
  const b = bones(p, GIANT), { t, len, shR, shL } = b, k = len / 24, w = GIANT.waist, head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD), mid = 1.2 + p.tw * 2.4;
  if (p.swoosh) swoosh(plate, b, p.swoosh, [A[3], A[4], WHITE]);
  head('mane');
  if (p.armBack) arm(plate, b.aR, false);
  leg(plate, b.R, false);
  leg(plate, b.L, true);
  plate.group(INK, (g) => { const m = trunk(GIANT, b, p); throat(g, GIANT, b); g.form(SKIN, m, { round: 0.3 }); chest(g, GIANT, b, p); });
  plate.group(INK, (g) => { // harness
    g.limb(B, add(shR, [2, 3.6]), t(mid, 13.4 * k), [1.3]); g.limb(B, add(shL, [-1.6, 3.4]), t(mid, 13.4 * k), [1.3]); g.limb(B, t(mid - 1, 13.4 * k), t(-10.6, 11 * k), [1.2]); g.limb(B, t(mid + 1, 13.4 * k), t(11, 11 * k), [1.2]);
    g.ball(D, t(mid, 13.6 * k), 2.2); g.dab(D[2], t(mid - 0.3, 14 * k), 1.2, 1);
  });
  plate.loose('kilt', p.hip, b.lean);
  plate.group(INK, (g) => { // a wide belt
    g.form(B, [t(-w - 1.6, 4), t(w + 1.8, 4), t(w + 2, -0.6), t(-w - 2, -0.6)], { curve: false, bias: 0.12 }); g.line(B[0], [t(-w - 3, -0.6), t(w + 3, -0.6)], 0.4);
    g.dab(D[1], t(mid + 1, 1.7), 5, 4); g.dab(D[2], t(mid + 0.6, 2.6), 3, 1); g.dab(D[0], t(mid + 1, 1.4), 2, 1.2); for (const x of [-8, -5.4, 7.4]) g.dab(D[2], t(x, 1.7), 1, 1);
  });
  const top = () => { face(plate, b.head, p.face, FACE, { brow: HAIR[0], bias: 0.16, more: beard(p.face) }); ear(plate, b.head, 1.08); crown(plate, b.head); head('lock'); };
  if (!p.armsOver) top();
  if (!p.armBack) arm(plate, b.aR, false);
  arm(plate, b.aL, true);
  if (p.armsOver) top();
}

const LOW = {
  stance: STANCE,
  crouch: P({ hip: [-6, 20], sh: [1, 40], head: [2, -1], hL: [26, 36], hR: [9, 28], fL: [17, 0, 0], fR: [-19, 0, 0] }),
  block: P({ hip: [-5, 37], sh: [-3, 61], head: [-1, -2, -8], tw: 0.5, hL: [19, 72], hR: [15, 56], fL: [15, 0, 0], fR: [-20, 0, 0] }),
  blockLow: P({ hip: [-8, 20], sh: [-4, 39], head: [-1, -2, -8], tw: 0.5, hL: [19, 48], hR: [16, 30], fL: [15, 0, 0], fR: [-20, 0, 0] }),

  rise: P({ hip: [0, 42], sh: [3, 66], hL: [22, 78], hR: [-20, 72], fL: [10, 13, -30], fR: [-11, 7, -50], armBack: true }),
  peak: P({ hip: [-2, 45], sh: [4, 66], head: [1, 0, -8], hL: [27, 58], hR: [-14, 56], fL: [12, 23, -20], fR: [-13, 19, -45] }),
  fall: P({ hip: [-1, 44], sh: [2, 67], hL: [25, 76], hR: [-22, 74], fL: [11, 7, -14], fR: [-13, 9, -34], armBack: true }),
  land: P({ hip: [-4, 26], sh: [3, 47], head: [2, -2, -8], hL: [26, 34], hR: [-10, 32] }),

  lp0: P({ hip: [-5, 37], sh: [-3, 62], hL: [6, 60], hR: [8, 48], tw: 0 }),
  lp1: P({ hip: [2, 37], sh: [6, 61], head: [1, -1, -4], hL: [42, 65], hR: [6, 48], fL: [20, 0, 0], tw: 0.6, face: 'yell' }),
  lp2: P({ hip: [0, 37], sh: [3, 62], hL: [30, 61], hR: [8, 49], tw: 0.3 }),

  hp0: P({ hip: [-4, 36], sh: [-5, 60], head: [1, -1, 0], hL: [4, 44], hR: [-6, 40], tw: 0.3 }),
  hp1: P({ hip: [-4, 39], sh: [-9, 63], head: [2, -1, 6], hL: [-6, 94], hR: [-18, 90], eL: 1, eR: 1, tw: 0.2, face: 'yell', armsOver: true }),
  hp2: P({ hip: [0, 41], sh: [-2, 66], head: [2, -1, 0], hL: [14, 97], hR: [4, 96], eL: 1, eR: 1, fL: [21, 5, 10], tw: 0.4, face: 'yell', armsOver: true }),
  hp3: P({ hip: [5, 33], sh: [15, 52], head: [2, -3, -10], hL: [50, 46], hR: [42, 41], fL: [28, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell', swoosh: ['aL', -84] }),
  hp4: P({ hip: [4, 31], sh: [13, 48], head: [3, -4, -14], hL: [46, 28], hR: [36, 25], fL: [27, 0, 0], fR: [-20, 0, 0], tw: 0.7 }),
  hp5: P({ hip: [0, 35], sh: [6, 58], head: [2, -2, -6], hL: [32, 42], hR: [16, 38], fL: [22, 0, 0], tw: 0.4 }),

  lk0: P({ hip: [-6, 35], sh: [-7, 59], hL: [14, 58], hR: [-6, 46], fL: [12, 10, 10], fR: [-17, 0, 0] }),
  lk1: P({ hip: [0, 32], sh: [-8, 54], head: [1, 0, 6], hL: [14, 60], hR: [-26, 48], fL: [36, 1, 6], fR: [-14, 0, 0], tw: 0, face: 'yell' }),
  lk2: P({ hip: [-3, 35], sh: [-5, 58], hL: [18, 58], hR: [-8, 47], fL: [22, 2, 4], fR: [-17, 0, 0] }),

  hk0: P({ hip: [-6, 37], sh: [-8, 60], head: [1, 0, 4], hL: [16, 60], hR: [-10, 48], fL: [8, 16, -20], fR: [-14, 0, 0], tw: 0 }),
  hk1: P({ hip: [-2, 40], sh: [-9, 63], head: [1, 0, 6], hL: [12, 66], hR: [-22, 52], fL: [22, 32, 50], fR: [-9, 0, 0], tw: 0 }),
  hk2: P({ hip: [12, 38], sh: [-4, 57], head: [2, -1, 8], hL: [12, 66], hR: [-28, 50], fL: [57, 27, 80], fR: [0, 0, 0], tw: 0, face: 'yell', swoosh: ['L', 58] }),
  hk3: P({ hip: [7, 37], sh: [-3, 58], head: [1, -1, 4], hL: [15, 62], hR: [-22, 50], fL: [42, 18, 30], fR: [-6, 0, 0], tw: 0 }),
  hk4: P({ hip: [1, 36], sh: [0, 60], hL: [22, 58], hR: [-4, 48], fL: [25, 3, 8], fR: [-14, 0, 0], tw: 0.1 }),

  alk: P({ hip: [0, 34], sh: [-3, 58], head: [1, 0, 4], hL: [20, 70], hR: [-24, 64], fL: [37, 3, -6], fR: [-2, 14, -30], face: 'yell', armBack: true }),
  ahk0: P({ hip: [0, 42], sh: [1, 66], hL: [20, 70], hR: [-20, 66], fL: [18, 26, 20], fR: [-9, 16, -40], armBack: true }),
  ahk: P({ hip: [6, 38], sh: [-5, 59], head: [1, 0, 6], hL: [12, 72], hR: [-30, 62], fL: [56, 24, 66], fR: [8, 14, -40], face: 'yell', armBack: true, swoosh: ['L', 56] }),

  th0: P({ hip: [-3, 37], sh: [3, 61], hL: [26, 66], hR: [14, 58], tw: 0.3 }),
  th1: P({ hip: [4, 35], sh: [11, 58], head: [1, -2, -6], hL: [40, 56], hR: [34, 38], fL: [24, 0, 0], tw: 0.6, face: 'yell' }),
  hold: P({ hip: [0, 38], sh: [0, 62], head: [0, -1, 6], hL: [30, 60], hR: [26, 44], fL: [19, 0, 0], tw: 0.5, face: 'yell' }),
  toss: P({ hip: [7, 33], sh: [16, 53], head: [2, -3, -12], hL: [46, 38], hR: [36, 28], fL: [29, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell' }),

  hurt: P({ hip: [-7, 37], sh: [-14, 58], head: [-1, -1, 20], hL: [8, 46], hR: [-34, 44], fL: [15, 0, 0], fR: [-20, 0, 0], tw: 0, face: 'hurt' }),
  hurt2: P({ hip: [-5, 37], sh: [-9, 60], head: [0, -1, 10], hL: [14, 46], hR: [-26, 44], fL: [15, 0, 0], fR: [-19, 0, 0], tw: 0, face: 'hurt' }),
  gut: P({ hip: [-9, 34], sh: [4, 52], head: [4, -4, -24], hL: [16, 34], hR: [4, 32], fL: [15, 0, 0], fR: [-20, 0, 0], tw: 0.5, face: 'hurt' }),
  blocked: P({ hip: [-9, 35], sh: [-9, 58], head: [-1, -2, -6], tw: 0.5, hL: [12, 70], hR: [8, 54], fL: [13, 0, 0], fR: [-23, 0, 0] }),
  grabbed: P({ hip: [-3, 38], sh: [-9, 60], head: [0, 0, 14], hL: [14, 76], hR: [-34, 72], fL: [12, 8, -20], fR: [-13, 9, -30], tw: 0, face: 'hurt', armBack: true }),
  tumble: P({ hip: [-2, 38], sh: [-8, 60], head: [-1, -1, 18], hL: [16, 74], hR: [-32, 70], fL: [22, 12, 10], fR: [0, 5, -20], tw: 0, face: 'hurt', armBack: true, spin: [62, 0, 38] }),
  down: P({ hip: [-2, 38], sh: [-3, 62], head: [0, -1, 0], hL: [22, 44], hR: [4, 42], fL: [8, 0, -30], fR: [-6, 5, -30], tw: 0.7, face: 'out', spin: [90, 0, 0], shift: [40, 15] }),
  kneel: P({ hip: [-8, 22], sh: [3, 41], head: [3, -4, -20], hL: [24, 20], hR: [4, 14], fL: [16, 0, 0], fR: [-22, 9, -40], face: 'out' }),

  win0: P({ hip: [0, 40], sh: [0, 65], hL: [14, 44], hR: [-14, 44], eR: -1, eL: 1, fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0, face: 'set' }),
  win1: P({ hip: [0, 40], sh: [0, 65], head: [0, 0, 6], hL: [24, 86], hR: [-24, 84], eR: -1, eL: 1, fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0, face: 'yell' }),
  intro0: P({ hip: [0, 40], sh: [0, 64], head: [0, -1, -6], hL: [14, 54], hR: [4, 48], fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0.2 }),
  intro1: P({ hip: [0, 39], sh: [1, 64], hL: [18, 58], hR: [10, 58], fL: [14, 0, 0], fR: [-15, 0, 0], tw: 0.2, face: 'yell' }),
};
// He breathes like a bellows and walks like something that was not meant to move. While he waits he
// drives one iron fist into the other, twice, and looks at you over them.
Object.assign(LOW, {
  win2: P({ hip: [0, 39], sh: [0, 63], head: [0, -1, -4], hL: [24, 82], hR: [-24, 80], eR: 1, eL: -1, fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0, face: 'smile' }),
  fig0: P({ hip: [-2, 39], sh: [1, 64], hL: [24, 56], hR: [-8, 60], tw: 0.1 }),
  fig1: P({ hip: [-2, 38], sh: [2, 62], head: [0, -1, -4], hL: [19, 56], hR: [9, 55], tw: 0.35 }),
});
export const FIDGET = [['fig0', 10], ['fig1', 12], ['fig0', 9], ['fig1', 26]];
export const WIN = [['win1', 26], ['win2', 12]], TEMPO = 9;
export const POSES = stand(cycles(upright(tall(LOW, 43, 5), 39, 48), { stride: 9, lift: 6, bounce: 2, sway: 1.4, roll: 2.4, idle: (a, s) => ({ hip: [0, s * 0.6 - 0.4], sh: [s * 0.5, s * 2 - 0.6], head: [0, -s * 0.7], hL: [s * 1.2, s * 1.6], hR: [-s * 1.6, s * 1.4] }) }), GIANT);
