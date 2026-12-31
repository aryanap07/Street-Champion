// Doctor Lucien Grave, of Saint Grave's. A white coat to the calves, black underneath and black gloves, a
// cravat the colour of what he studies, long silver hair, and not a stain on him anywhere.
import { A, B, CC, D, HAIR, INK, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, SURGEON, bones, calf, ear, face, fist, fore, locks, palm, shade, sheet, shoe, strand, swoosh, swung, throat, trunk, upper, wholeLeg } from './body.js';
import { striker } from './poses.js';

// skin, hair, five tones of A and of B, three of C and of D, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const PALE = ['#40242c', '#84585c', '#b88c84', '#dcb8a8', '#f0d4c4', '#f8ece0'];
export const PALETTES = [
  set(PALE, ['#383c50', '#687088', '#a0a8bc', '#d0d6e2', '#f8f8f8'], ['#20283c', '#4c5870', '#8c9cb0', '#c8d4dc', '#f4f8f8'], ['#08080c', '#16161c', '#28282f', '#46464f', '#7c7c88'], ['#40040c', '#901020', '#d83840'], ['#504020', '#b09038', '#f0e090'], '#7098b8', '#a85c58'),
  set(PALE, ['#060608', '#16161e', '#2c2c38', '#4c4c5c', '#8888a0'], ['#080a10', '#181c26', '#2e3442', '#4c5466', '#8a94a8'], ['#200408', '#480c14', '#781c28', '#a83c48', '#d88890'], ['#403c30', '#989078', '#f0ecd8'], ['#404448', '#9098a0', '#e8ecf0'], '#7898b0', '#a05050'),
  set(PALE, ['#302010', '#604420', '#987438', '#d0a858', '#f8e0a0'], ['#101c18', '#243c34', '#446458', '#74968a', '#b8d4c8'], ['#0c0c0c', '#1c1c1a', '#32322c', '#50503f', '#8a8a78'], ['#083018', '#187040', '#60c880'], ['#504020', '#b09038', '#f0e090'], '#409060', '#a85858'),
  set(PALE, ['#280808', '#581410', '#902820', '#c85038', '#f0a080'], ['#181020', '#382848', '#604c78', '#9480b0', '#d4c8e8'], ['#0a0810', '#1a1624', '#2c263e', '#48405e', '#7c7498'], ['#382008', '#886018', '#e0b850'], ['#404448', '#9098a0', '#e8ecf0'], '#9060a8', '#a85060'),
];

const FACE = { // narrow and even, with a fine straight nose
  skull: [[-4.7, 13.8], [0, 16], [4.3, 14.2], [5.2, 10.8], [4.9, 9], [6.3, 6.4], [5.2, 5.6], [5.1, 3.2], [4.8, 0.8], [3.4, -1.2], [1.2, -1.3], [-1, 0], [-3.7, 3.6], [-5, 9]],
  cheek: [[-4.6, 9], [-1.4, 7.4], [0, 3.6], [1.6, -1.6], [-3, -1.4]], from: [-0.6, 10.8],
  rows: {
    set: ['.........', '.bbbb.bbb', 'bbb......', '.........', '.kkkk.kkk', 'k.eii..ei', '...ii...i', '.........', '.........', '.....2...', '.....2...', '.........', '...0000..', '.........', '.........', '.........'],
    smile: ['.........', '.bbbb.bbb', 'bbb......', '.........', '.kkkk.kkk', 'k.eii..ei', '.........', '.........', '.........', '.....2...', '.....2...', '......0..', '...000...', '.........', '.........', '.........'],
    yell: ['.........', 'bb.....b.', '.bbbb.bb.', '.........', '.kkkk.kkk', 'k.eii..ei', '...ii...i', '.........', '.........', '.....2...', '....111..', '...www...', '...kkk...', '....0....', '.........', '.........'],
    hurt: ['.........', '....b.b..', '.bbbb.bb.', 'bb.......', '.........', '.kkkk.kkk', '.........', '.........', '.........', '.....2...', '....11...', '...kkk...', '....0....', '.........', '.........', '.........'],
    out: ['.........', '.........', '.bbbb.bbb', 'bb..b....', '.........', 'kkkk..kkk', '.........', '.........', '.........', '.....2...', '.....2...', '.........', '...000...', '.........', '.........', '.........'],
  },
};
// Combed back, every hair of it; one strand is left out, on purpose.
const crown = (plate, f, sway) => {
  const q = swung(f, sway);
  plate.group(INK, (g) => {
    g.form([HAIR[0], HAIR[1], HAIR[2], HAIR[3]], [f(5.3, 11.8), f(5.6, 14), f(3.8, 16.2), f(0, 17), f(-3.8, 15.8), f(-5.8, 12.6), f(-6.2, 8.6), f(-6, 3.4), f(-4, 2.6), f(-3.4, 6.4), f(-3, 9.8), f(-1.8, 12.4), f(1.4, 13.6), f(4, 13)], { round: 0.7 });
    g.curve(HAIR[4], [f(4.2, 14.9), f(1, 15.9), f(-2.6, 15)], [0.45, 0.2]); g.curve(HAIR[1], [f(2.4, 14.4), f(-1.4, 15), f(-5.4, 13)], [0.4, 0.25]); g.curve(HAIR[1], [f(-1.4, 12.8), f(-4, 12.8), f(-6, 11)], [0.4, 0.2]); g.curve(HAIR[0], [f(-3, 9.6), f(-5, 9.4), f(-6, 8)], [0.4, 0.2]);
  });
  plate.group(INK, (g) => locks(g, HAIR, [[[f(3, 14.8), q(5.6, 13.6, 0.3), q(6.3, 10.6, 0.8), q(5.8, 7.6, 1.2)], 0.75, 0.1]]));
};
export const LOOSE = {
  crown: { chains: [{ at: [0, 15], n: 2, len: [3.4, 3.4], rest: [128, 136], k: [0.3, 0.18], g: 0.04, drag: 0.9 }], draw(plate, f, { sway }) { crown(plate, f, sway[0]); } },
  tail: { // long, straight, and brushed
    chains: [{ at: [-4.6, 9], n: 6, len: [4, 4.6, 5, 5, 4.6, 4], rest: [240, 262, 268, 268, 268, 266], k: [0.5, 0.26, 0.13, 0.08, 0.05, 0.04], g: 0.26, drag: 0.92, wind: 1 }],
    draw(plate, f, { pts: [q] }) { plate.group(INK, (g) => strand(g, [HAIR[0], HAIR[1], HAIR[2], HAIR[3]], q, (u) => 2.7 - u * 1.3, { tip: 2.6, bias: -0.12, lines: [[-0.3, HAIR[0], 0.05, 0.95], [0.35, HAIR[4], 0.1, 0.5, 0.4]] })); },
  },
  back: { // the coat
    chains: [[-9, 10, 252], [-6, 10, 259], [-2.8, 9, 264], [0.6, 8, 269]].map(([x, y, a], i) => ({ at: [x, y], n: 7, len: [6.4, 7, 7.2, 7.2, 7, 6.6, 5.4], rest: [a, a + 2, a + 2, a, a - 3, a - 7, a - 11], k: [0.4, 0.16, 0.08, 0.05, 0.035, 0.03, 0.02], g: 0.22, drag: 0.92, wind: 1.3 - i * 0.12 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => sheet(g, [CC[0], CC[0], CC[1]], pts.slice(2), { bias: -0.1, scallop: 0.8 })); plate.group(INK, (g) => sheet(g, A, pts.slice(0, 3), { bias: -0.16, fold: A[1], hem: A[1], scallop: 1.4 })); },
  },
  front: { // at: shoulders and collar, far side first
    chains: [[-9.4, 6, 262], [-5.8, 5, 264], [6.8, 5, 272], [9.6, 6, 268]].map(([x, y, a], i) => ({ at: [x, y], n: 5, len: [5, 6, 6.6, 6.6, 5.6], rest: [a, a, a - 1, a - 3, a - 6], k: [0.5, 0.18, 0.09, 0.06, 0.04], g: 0.22, drag: 0.905, wind: 1.1 - (i > 1 ? 0.25 : 0) })),
    draw(plate, f, { pts: [a, b, c, d], at }) {
      plate.group(INK, (g) => { g.form(A, [at[0], at[1], at[2], at[3], ...b, ...a.slice().reverse()], { bias: -0.08, curve: false, round: 0.3 }); g.curve(A[1], a.map((q, i) => mixp(q, b[i], 0.45)), [0.3, 0.45]); });
      plate.group(INK, (g) => { g.form(A, [at[4], at[5], at[6], at[7], ...c, ...d.slice().reverse()], { bias: 0.1, curve: false, round: 0.3 }); g.curve(A[1], c.map((q, i) => mixp(q, d[i], 0.6)), [0.3, 0.45]); g.line(A[4], [at[7], ...c.slice(0, 4)], 0.4); });
    },
  },
};
function leg(plate, l, lead) {
  const d = shade(lead);
  plate.group(INK, (g) => { wholeLeg(g, B, SURGEON, l, d + 0.02, 0.3); const n = angle(l.hip, l.knee), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w); if (lead) g.line(B[4], [a(0.3, -3.2), a(0.8, -2.8)], [0.5, 0.2]); });
  shoe(plate, l, [B[0], B[0], B[1], B[3], B[4]], 'boot', d + 0.1);
  plate.group(INK, (g) => { calf(g, [B[0], B[0], B[1], B[2], B[4]], SURGEON, l, d + 0.1, 0.8, 0.4, 1); const n = angle(l.knee, l.ankle), q = mixp(l.knee, l.ankle, 0.44); g.line(B[4], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.4); });
}
function arm(plate, a, k, lead, open) {
  const d = shade(lead, 0.16), n = angle(a.elbow, a.hand), m = angle(a.sh, a.elbow), q = mixp(a.elbow, a.hand, 0.68);
  plate.group(INK, (g) => fore(g, B, SURGEON, a, d + 0.1, 0.3, 0.66)); // gloves, up into the sleeve
  plate.group(INK, (g) => {
    upper(g, A, SURGEON, a, d, 1); fore(g, A, SURGEON, a, d, 1.1, 0, 0.8);
    g.line(CC[1], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.55); g.line(A[1], [polar(a.elbow, m + 100, 3.4), polar(a.elbow, m + 180, 1)], 0.4); if (lead) g.line(A[4], [polar(mixp(a.sh, a.elbow, 0.15), m + 90, 3), polar(mixp(a.sh, a.elbow, 0.75), m + 90, 2.4)], [0.55, 0.25]);
  });
  (open ? palm : fist)(plate, a.hand, k, SURGEON.hand, B, d + 0.16);
}

export function draw(plate, p) {
  const b = bones(p, SURGEON), { t, len, shR, shL } = b, k = len / 24, w = SURGEON.waist, front = p.front === 'R', mid = 1 + p.tw * 1.6, head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD);
  if (p.swoosh) swoosh(plate, b, p.swoosh, [A[2], A[3], WHITE]);
  head('tail');
  plate.loose('back', p.hip, b.lean);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false, p.open);
  leg(plate, b.R, false); leg(plate, b.L, true);
  plate.group(INK, (g) => { // buttoned to the throat
    throat(g, SURGEON, b); g.form(B, trunk(SURGEON, b, p), { round: 0.4, bias: 0.02 });
    g.line(B[0], [t(mid, len), t(mid, -2)], 0.4); for (const y of [13.6, 9.6, 5.6]) g.dab(D[1], t(mid + 1.2, y * k), 1.2, 1.2); g.curve(B[4], [t(w * 0.9, 4 * k), t(w + 1, 9 * k), t(7, 14 * k)], [0.25, 0.45]);
    g.line(B[0], [t(-w - 2, 1), t(w + 2, 1)], 0.6); g.dab(D[1], t(mid + 0.4, 1), 2, 1.6);
  });
  plate.loose('front', p.hip, b.lean, [add(shR, [-3, 0.6]), add(shR, [0.4, 4.6]), t(-3.4, len + 3.2), t(-4.6, 14 * k), add(shL, [3, 0.6]), add(shL, [-0.4, 4.6]), t(4.2, len + 3.2), t(7, 14 * k)]);
  plate.group(INK, (g) => g.form(A, [t(-5.4, len + 1), b.head(-6.2, 5), b.head(-3.4, 4), t(-1.8, len + 1)], { curve: false, bias: -0.14 }));
  face(plate, b.head, p.face, FACE, { brow: HAIR[0], bias: 0.32 }); ear(plate, b.head); head('crown');
  plate.group(INK, (g) => { g.form(CC, [t(-3, len + 2.4), t(1, len + 1.4), t(4.4, len + 2.2), t(4, len - 0.6), t(mid + 1.4, 18.4 * k), t(mid - 1.4, 18.4 * k), t(-2.4, len - 0.4)], { curve: false, bias: 0.05 }); g.dab(D[2], t(mid, len - 0.2), 1.4, 1.4); });
  plate.group(INK, (g) => { g.form(A, [t(-5.4, len + 0.4), b.head(-5, 3.4), b.head(-3.2, 2), t(-2.6, len - 1.6), t(-3.6, 16 * k)], { curve: false, bias: 0.05 }); g.form(A, [t(6.4, len + 0.4), t(6.8, len + 5), t(4.8, len + 3.8), t(4.2, len - 1), t(6, 16 * k)], { curve: false, bias: 0.2 }); });
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true, p.open); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true);
}
export const POSES = striker(SURGEON, { hip: [-3, 41], sh: [-4, 65], hL: [23, 66], hR: [-6, 45], eR: -1, open: true, fL: [18, 0, 0], fR: [-18, 0, 0], tw: 0.05 }, {
  lp1: { open: false }, hurt: { open: true },
  hp0: { open: false, hip: [-5, 33], sh: [-3, 56], hL: [13, 58], hR: [-10, 34], fL: [15, 0, 0], fR: [-17, 0, 0], tw: 0.1 },
  hp1: { open: false, hip: [1, 35], sh: [5, 58], hL: [14, 56], hR: [18, 40], fL: [19, 0, 0], fR: [-16, 0, 0], tw: 0.7 },
  hp2: { open: false, hip: [8, 43], sh: [15, 66], head: [0, 1, 8], hL: [34, 86], hR: [-4, 48], fL: [22, 0, 0], fR: [-12, 4, -30], tw: 0.5, eL: -1, eR: 1, front: 'R', swoosh: ['aL', 30] },
  hp3: { open: false, hip: [6, 43], sh: [11, 66], head: [0, 1, 6], hL: [27, 92], hR: [-4, 47], fL: [21, 0, 0], fR: [-12, 0, 0], tw: 0.5, eL: -1, eR: 1, front: 'R' },
  ahk: { fL: [57, 34, 60] },
  hk0: { hip: [-4, 43], sh: [-8, 65], fL: [10, 30, -10] },
  hk1: { hip: [2, 44], sh: [-9, 64], fL: [28, 44, 50] },
  hk2: { hip: [12, 44], sh: [-7, 56], head: [2, 0, 14], hL: [4, 62], hR: [-24, 44], fL: [64, 44, 84], fR: [2, 0, 0], swoosh: ['L', 54] },
  hk3: { hip: [8, 44], sh: [-6, 60], fL: [44, 34, 50] },
  win0: { hip: [0, 47], sh: [0, 71], head: [1, -1, -6], hL: [14, 66], hR: [8, 62], eL: -1, eR: -1, fL: [6, 0, 0], fR: [-6, 0, 0], tw: 0.15, open: false }, // the gloves, finger by finger
  win1: { hip: [0, 47], sh: [0, 71], head: [0, 0, 3], hL: [13, 65], hR: [3, 60], eL: -1, eR: -1, fL: [6, 0, 0], fR: [-6, 0, 0], tw: 0.15, open: false },
  intro0: { hip: [0, 47], sh: [0, 71], head: [1, -1, -6], hL: [14, 66], hR: [8, 62], eL: -1, eR: -1, fL: [6, 0, 0], fR: [-6, 0, 0], tw: 0.15, open: false },
  win2: { hip: [0, 47], sh: [-1, 71], head: [0, 0, 6], hL: [23, 68], gL: 24, hR: [-9, 48], eL: -1, eR: -1, fL: [7, 0, 0], fR: [-7, 0, 0], tw: 0.05, face: 'smile' }, // next, please
  fig0: { hip: [-1, 44], sh: [-1, 68], head: [1, -1, -6], hL: [13, 64], hR: [7, 60], eL: -1, eR: -1, tw: 0.2, open: false },
  fig1: { hip: [-1, 44], sh: [-1, 68], head: [0, 0, 4], hL: [14, 64], hR: [2, 58], eL: -1, eR: -1, tw: 0.2, open: false },
}, { // nothing hurries him
  stride: 11, bounce: 0.9, lift: 5, sway: 0.3, roll: 0.7, lean: 0, swing: 0.2,
  idle: (a, s, c) => ({ hip: [c * 0.6, s * 0.4 - 0.2], sh: [c * 0.3, s * 1.1 - 0.4], hL: [c * 1.6, s * 1.6], gL: 70 + c * 10, hR: [-c * 0.6, s * 0.9] }),
});
export const FIDGET = [['fig0', 18], ['fig1', 14], ['fig0', 12], ['fig1', 18], ['stance', 6]];
export const WIN = [['win0', 22], ['win1', 18], ['win2', 50]], TEMPO = 9;
