// Adrian Frost, detective, night shift. Shirtsleeves rolled to the elbow, a tie that gave up at midnight,
// a shoulder harness with nothing in it, black half-gloves, and hair he pushes back twenty times a night.
import { A, B, CC, D, HAIR, INK, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, BOXER, bones, calf, ear, face, fist, fore, locks, throat, shade, sheet, shoe, strand, swoosh, swung, thigh, trunk, upper } from './body.js';
import { striker } from './poses.js';

// skin, hair, five tones of A and of B, three of C and of D, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const FAIR = ['#3c1814', '#7c3c28', '#b06c48', '#dc9c70', '#f0c49c', '#f8e0c4'];
export const PALETTES = [
  set(FAIR, ['#1c100c', '#40281a', '#6c482c', '#a07848', '#d8b480'], ['#3c4660', '#7c8ca8', '#b4c4d4', '#dce6ec', '#f8f8f8'], ['#0a0a10', '#1a1a24', '#2e303e', '#4c5064', '#8088a0'], ['#280810', '#581420', '#943040'], ['#2c140c', '#5c3018', '#a06838'], '#3070a8', '#a86050'),
  set(FAIR, ['#08080c', '#181820', '#30303c', '#505060', '#9090a4'], ['#0c1420', '#1c2c44', '#344c70', '#5878a0', '#a0bcd8'], ['#100c0a', '#241c18', '#3c322c', '#5c5046', '#948674'], ['#383020', '#807050', '#d0c090'], ['#100c0c', '#2c2424', '#585050'], '#587858', '#a86050'),
  set(FAIR, ['#301008', '#602410', '#984820', '#d08040', '#f0c080'], ['#101810', '#283828', '#485c44', '#748c6c', '#b4c8a8'], ['#0c1018', '#1c2434', '#303c54', '#4c5c7c', '#8494b4'], ['#401010', '#902820', '#e07050'], ['#2c140c', '#5c3018', '#a06838'], '#407840', '#a86050'),
  set(FAIR, ['#404450', '#747884', '#a8acb8', '#d8dce4', '#f8f8f8'], ['#18080c', '#401018', '#701c28', '#a43c48', '#dc8c90'], ['#08080c', '#18181c', '#2c2c34', '#48484f', '#84848e'], ['#080808', '#282828', '#606060'], ['#201008', '#482818', '#885838'], '#8098a8', '#a86050'),
];
export const EDGE = [A[3], A[4], WHITE];

const FACE = { // long and lean, a straight nose, a square chin
  skull: [[-4.9, 13.6], [0, 15.8], [4.5, 14], [5.4, 10.8], [5.1, 9], [6.5, 6.4], [5.5, 5.4], [5.6, 3], [5.6, 0.4], [4.6, -1.4], [2, -1.8], [-0.8, -0.8], [-3.9, 3], [-5.2, 9]],
  cheek: [[-4.6, 8.4], [-1.8, 7], [-0.6, 3.2], [1.2, -1.4], [-3, -1.4]], from: [-1, 10.8],
  rows: {
    set: ['.........', '.bbbb....', 'bbb.b.bbb', '.........', '.kkkk.kkk', '..ei...ei', '.........', '.........', '.....2...', '.....2...', '.....22..', '.........', '...0000..', '....22...', '.........', '.........'],
    smile: ['.........', '.bbbb.bbb', 'bbb......', '.........', '.kkkk.kkk', '..ei...ei', '.........', '.........', '.....2...', '.....2...', '.....22..', '.......0.', '..00000..', '....22...', '.........', '.........'],
    yell: ['.........', 'bb.....b.', '.bbbb.bb.', '.........', '.kkkk.kkk', '..ei...ei', '.........', '.........', '.....2...', '....222..', '...1111..', '..wwwww..', '..kkkkk..', '...000...', '.........', '.........'],
    hurt: ['.........', '....b.b..', '.bbbb.bb.', 'bb.......', '.........', '.kkkk.kkk', '.........', '.........', '.....2...', '....222..', '...1111..', '..kkkkk..', '..wwww...', '...00....', '.........', '.........'],
    out: ['.........', '.........', '.bbbb.bbb', 'bbb......', '.........', 'kkkk..kkk', '.........', '.........', '.....2...', '.....2...', '.....22..', '.........', '...0000..', '....22...', '.........', '.........'],
  },
};
// Thrown back, and already falling forward again.
const mop = (plate, f, sway) => {
  const q = swung(f, sway);
  plate.group(INK, (g) => {
    g.form(HAIR, [f(5.8, 11.6), q(7.2, 14.6, 0.4), q(6.4, 17.8, 0.8), q(3, 19.6, 1), q(-0.6, 19.2, 1), q(-3, 19.8, 1.2), q(-6, 17.4, 1), q(-8.8, 16.6, 1.3), q(-7.4, 13, 0.8), q(-8.2, 9.4, 0.9), f(-5.8, 6), f(-4.2, 4.6), f(-3, 7), f(-2.8, 10.4), f(-1.4, 13), f(1.8, 13.8), f(4, 13)], { round: 0.8 });
    g.curve(HAIR[0], [f(1.6, 13.8), q(-0.6, 16.4, 0.6), q(-4.4, 17.4, 1)], [0.45, 0.2]); g.curve(HAIR[0], [f(-2, 12.6), f(-4.6, 13.6), q(-7, 13.6, 0.7)], [0.4, 0.2]); g.curve(HAIR[1], [f(-3.2, 9), f(-5, 9.6), f(-6.8, 8.6)], [0.5, 0.25]);
    g.curve(HAIR[4], [f(5.4, 16), q(3, 17.8, 0.8), q(0, 17.6, 0.9)], [0.55, 0.25]); g.curve(HAIR[3], [f(-3.2, 16.6), q(-5.8, 15.6, 0.9)], [0.5, 0.2]);
  });
  plate.group(INK, (g) => locks(g, HAIR, [[[f(3, 15.4), q(6, 14, 0.4), q(6.9, 11, 0.8), q(6.4, 8.2, 1.2)], 1.2, 0.02], [[f(1.4, 14.8), q(2.6, 12.4, 0.5), q(2.2, 10, 0.9)], 1, -0.05]]));
};
export const LOOSE = {
  mop: { chains: [{ at: [-1, 15], n: 2, len: [3.4, 3.4], rest: [128, 136], k: [0.3, 0.18], g: 0.04, drag: 0.9, wind: 0.9 }], draw(plate, f, { sway }) { mop(plate, f, sway[0]); } },
  tail: { // the shirt has come out at the back
    chains: [[-6.4, 1, 244], [-3.6, 0.4, 254], [-0.6, 0, 262]].map(([x, y, a]) => ({ at: [x, y], n: 3, len: [3, 3.2, 3], rest: [a, a + 4, a + 4], k: [0.32, 0.14, 0.09], g: 0.18, drag: 0.9, wind: 1 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => sheet(g, A, pts, { bias: -0.2, fold: A[1], scallop: 0.8 })); },
  },
  tie: { // hangs from the collar, and flies
    chains: [{ at: [0, 0], n: 5, len: [3, 3.4, 3.4, 3.2, 2.6], rest: -90, k: [0.12, 0.05, 0.03, 0.02, 0.02], g: 0.26, drag: 0.93, wind: 1 }],
    draw(plate, f, { pts: [q] }) { plate.group(INK, (g) => strand(g, CC, q, (u) => 0.8 + u * 1.1, { bias: 0.05, tip: 1.4, lines: [[-0.3, CC[0], 0.1, 1, 0.35]] })); },
  },
};

function trousers(plate, l, lead) {
  const d = shade(lead);
  plate.group(INK, (g) => { calf(g, B, BOXER, l, d - 0.04, 0.7, 0, 0.94); thigh(g, B, BOXER, l, d, 0.4); g.curve(B[0], [mixp(l.knee, l.ankle, 0.8), polar(mixp(l.knee, l.ankle, 0.9), angle(l.knee, l.ankle) + 90, 4)], 0.3);
    const n = angle(l.hip, l.knee), s = angle(l.knee, l.ankle), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w), c = (q, w) => polar(mixp(l.knee, l.ankle, q), s - 90, w);
    g.line(B[0], [a(0.98, -4), a(0.86, 1)], [0.5, 0.2]); g.line(B[0], [a(1.02, -4), c(0.2, 0)], [0.5, 0.2]); g.line(B[0], [a(0.12, -5), a(0.34, 1)], [0.5, 0.2]); g.line(B[0], [c(0.5, -4), c(0.62, 1)], [0.4, 0.2]); if (d >= 0) g.line(B[4], [a(0.3, -3.6), a(0.8, -3)], [0.5, 0.2]);
  });
  shoe(plate, l, [B[0], B[1], D[0], D[1]], 'boot', d);
}
function arm(plate, a, k, lead) {
  const d = shade(lead, 0.18), n = angle(a.elbow, a.hand), m = angle(a.sh, a.elbow), e = mixp(a.elbow, a.hand, 0.16);
  plate.group(INK, (g) => { fore(g, SKIN, BOXER, a, d); g.curve(SKIN[2], [polar(mixp(a.elbow, a.hand, 0.2), n - 80, 1.4), mixp(a.elbow, a.hand, 0.4), polar(mixp(a.elbow, a.hand, 0.7), n + 80, 0.6)], [0.5, 0.25]); if (lead) g.line(SKIN[5], [polar(mixp(a.elbow, a.hand, 0.3), n + 90, 2.2), polar(mixp(a.elbow, a.hand, 0.6), n + 90, 1.6)], 0.4); });
  plate.group(INK, (g) => { // the sleeve, and its roll
    upper(g, A, BOXER, a, d, 1); fore(g, A, BOXER, a, d, 1, 0, 0.14);
    g.line(A[1], [polar(mixp(a.sh, a.elbow, 0.5), m - 90, 5), polar(mixp(a.sh, a.elbow, 0.72), m - 40, 1)], 0.4); g.line(A[1], [polar(mixp(a.sh, a.elbow, 0.84), m + 90, 5), polar(mixp(a.sh, a.elbow, 0.7), m + 40, 1)], 0.35);
  });
  plate.group(INK, (g) => g.limb(A, polar(e, n + 90, 4.4), polar(e, n - 90, 4.4), [1.4], d + 0.08));
  plate.group(INK, (g) => { fore(g, [B[0], B[1], B[2], B[3]], BOXER, a, d + 0.1, 0.5, 0.82); });
  fist(plate, a.hand, k, BOXER.hand, [B[0], B[1], B[2], SKIN[3], SKIN[4], SKIN[5]].slice(0, 4), d + 0.16);
}

export function draw(plate, p) {
  const b = bones(p, BOXER), { t, len, shR, shL } = b, k = len / 24, w = BOXER.waist, front = p.front === 'R', mid = 1.2 + p.tw * 2.6;
  if (p.swoosh) swoosh(plate, b, p.swoosh, EDGE);
  plate.loose('tail', p.hip, b.lean);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false);
  trousers(plate, b.R, false); trousers(plate, b.L, true);
  plate.group(INK, (g) => { // the shirt, open at the throat, tight over the chest
    throat(g, BOXER, b); g.form(A, trunk(BOXER, b, p), { round: 0.45, bias: 0.05 });
    g.form(SKIN, [t(-2.6, len + 2.6), t(mid, 17.6 * k), t(3.6, len + 2.6)], { inside: true, curve: false, bias: -0.1 });
    g.curve(A[1], [t(-7.6, 15.6 * k), t(-4, 12.8 * k), t(mid - 0.6, 13.6 * k)], [0.3, 0.5]); g.curve(A[1], [t(8.4, 15.4 * k), t(5.6, 12.8 * k), t(mid + 0.8, 13.6 * k)], [0.3, 0.5]);
    g.line(A[1], [t(mid, 13 * k), t(mid - 0.4, 2)], 0.35); for (const [x, y, u, v] of [[-5.6, 9, -1.4, 6], [6.6, 8.4, 2.8, 5.4], [-5.4, 4.6, -2, 3.4]]) g.line(A[1], [t(x, y * k), t(u, v * k)], [0.45, 0.2]);
  });
  plate.group(INK, (g) => { // belt
    g.form(B, [t(-w - 1.8, 2.4), t(w + 1.8, 2.4), t(w + 2.2, -3), t(-w - 2.2, -3)], { curve: false }); g.line(D[1], [t(-8, 1.2), t(8, 1.2)], 0.9); g.dab(A[3], t(mid + 1.6, 1.2), 2.6, 2.2);
  });
  plate.loose('tie', t(mid, 18.6 * k), b.lean);
  plate.group(INK, (g) => { // the harness
    g.limb(D, add(shR, [1.6, 4]), t(-6.4, 9.6 * k), [1.05]); g.limb(D, add(shL, [-1.8, 3.8]), t(7.4, 9.4 * k), [1.05]); g.limb(D, t(-6.4, 9.6 * k), t(-7.6, 13.6 * k), [0.9]);
    if (p.tw < 0.8) g.form([D[0], D[0], D[1]], [t(6.4, 11.4 * k), t(9.4, 11 * k), t(9, 5.4 * k), t(6.8, 6 * k)], { curve: false }); // nothing in it
  });
  plate.group(INK, (g) => { g.form(A, [t(-5, len + 1.6), t(-4.4, len + 5), t(-1.8, len + 4.4), t(mid - 0.4, 18.8 * k), t(-3.4, 18.6 * k)], { curve: false, bias: -0.05 }); g.form(A, [t(5.6, len + 1.6), t(5.2, len + 4.6), t(3.4, len + 4.2), t(mid + 0.4, 18.8 * k), t(5, 18.4 * k)], { curve: false, bias: 0.2 }); g.ball(CC, t(mid, 18.6 * k), 1.2); });
  face(plate, b.head, p.face, FACE, { brow: HAIR[0], bias: 0.22 }); ear(plate, b.head); plate.loose('mop', b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD);
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true);
}
export const POSES = striker(BOXER, { hip: [-3, 44], sh: [-2, 68], head: [0, 0, 3], hL: [19, 64], hR: [8, 62], fL: [15, 0, 0], fR: [-15, 0, 0], tw: 0.35 }, {
  hk0: { hip: [-4, 43], sh: [-8, 66], fL: [6, 20, -30] },
  hk1: { hip: [3, 45], sh: [-7, 66], fL: [26, 46, 40] },
  hk2: { hip: [9, 46], sh: [-9, 60], head: [2, 0, 12], hL: [4, 66], hR: [-24, 50], fL: [59, 60, 86], swoosh: ['L', 66] },
  hk3: { hip: [6, 45], sh: [-6, 62], fL: [40, 34, 44] },
  win0: { hip: [0, 47], sh: [0, 71], head: [1, -1, -8], hL: [11, 66], hR: [-12, 48], eL: -1, eR: -1, fL: [7, 0, 0], fR: [-8, 0, 0], tw: 0.1, face: 'set' }, // the tie, straightened
  win1: { hip: [0, 47], sh: [0, 71], head: [0, 0, 5], hL: [4, 90], gL: 150, hR: [-12, 48], eL: -1, eR: -1, fL: [7, 0, 0], fR: [-8, 0, 0], tw: 0.1, face: 'smile' }, // the hair, pushed back
  win2: { hip: [0, 47], sh: [-1, 71], head: [0, 0, 6], hL: [11, 48], hR: [-12, 48], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-8, 0, 0], tw: 0.05, face: 'smile' },
  intro0: { hip: [0, 47], sh: [0, 71], head: [1, -1, -8], hL: [11, 66], hR: [-12, 48], eL: -1, fL: [7, 0, 0], fR: [-8, 0, 0], tw: 0.1 },
  fig0: { hip: [-1, 45], sh: [0, 69], head: [0, 0, 6], hL: [4, 88], gL: 150, eL: -1, hR: [-12, 48], eR: -1, tw: 0.1 }, // the hair again
  fig1: { hip: [-1, 45], sh: [0, 69], head: [0, 0, 2], hL: [15, 68], eL: -1, hR: [5, 64], eR: -1, tw: 0.2 }, // the gloves, pulled tight
}, { // light on his feet, and careful
  stride: 10, bounce: 1.8, lift: 7, lean: 1.4,
  idle: (a, s, c) => ({ hip: [c * 0.7, s * 0.7 - 0.4], sh: [c * 0.4, s * 1.3 - 0.5], hL: [c * 1.4, s * 1.8], hR: [-c * 1.1, -s * 1.3], fR: [0, Math.max(0, s) * 1.2, -Math.max(0, s) * 7] }),
});
export const FIDGET = [['fig0', 20], ['stance', 8], ['fig1', 12], ['stance', 5], ['fig1', 12]];
export const WIN = [['win1', 24], ['win0', 24], ['win2', 40]], TEMPO = 7;
