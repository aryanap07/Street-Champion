// Tess Volt, who keeps the lighthouse, and its flame, burning until morning. A keeper's jacket cut
// short, gloves to the elbow because the lamp is hot, goggles because it is bright, and pink hair,
// because it is dark enough out there.
import { A, B, CC, D, HAIR, INK, SKIN, WHITE, add, angle, mixp, polar } from './rig.js';
import { HEAD, SPRINTER, bones, calf, ear, face, fist, fore, neck, shade, shoe, strand, swoosh, swung, trunk, wholeLeg, upper } from './body.js';
import { striker } from './poses.js';

// skin, hair, jacket, tights and gloves, top, stripe, white, eyes, lips
const set = (skin, hair, a, b, c, d, eye, lip) => ['#000000', '#0c0810', ...skin, ...hair, ...a, ...b, ...c, ...d, '#f8f8f8', eye, lip];
const FAIR = ['#582028', '#985048', '#d08870', '#f0b898', '#f8d8c0', '#f8f0e0'];
export const PALETTES = [
  set(FAIR, ['#380828', '#781050', '#b82470', '#e85898', '#f8b0d0'], ['#3c2406', '#7c4c0c', '#c0801c', '#e4b040', '#f0d488'], ['#080810', '#181820', '#282838', '#484860', '#8080a0'], ['#506070', '#a8b8c8', '#f8f8f8'], ['#085868', '#10b8d0', '#a0f8f8'], '#1890a8', '#d83868'),
  set(FAIR, ['#082038', '#085878', '#10a0b8', '#50e0e0', '#c0f8f0'], ['#380818', '#781028', '#c02838', '#f05858', '#f8a8a0'], ['#101018', '#282830', '#404850', '#687080', '#a0a8b8'], ['#303038', '#606878', '#a8b0c0'], ['#785008', '#f0b010', '#f8f088'], '#287098', '#e04868'),
  set(FAIR, ['#183008', '#386808', '#68b010', '#a8e838', '#e0f8a0'], ['#181830', '#303060', '#505098', '#8080d0', '#c0c0f8'], ['#100818', '#201830', '#382850', '#584878', '#9080b8'], ['#404060', '#8888b0', '#e0e0f8'], ['#702060', '#e048b8', '#f8b0e8'], '#408028', '#d04070'),
  set(FAIR, ['#282830', '#585868', '#9898a8', '#d0d0d8', '#f8f8f8'], ['#082818', '#105838', '#189860', '#48d090', '#a8f8d0'], ['#180810', '#381018', '#602028', '#904048', '#c88080'], ['#282028', '#585058', '#a098a0'], ['#802008', '#f06018', '#f8c080'], '#806020', '#c83050'),
];

const FACE = { // round and small, with wide eyes far apart and hardly a nose
  skull: [[-5, 13.2], [0, 15.4], [4.8, 13.4], [5.9, 9.8], [5.8, 6.2], [4.4, 3.2], [2, 1.7], [-0.6, 2.2], [-4, 5], [-5.3, 9]],
  cheek: [[-4.8, 7], [-3, 6], [-1, 3.4], [0.6, 1.4], [-4, 1]], from: [-2.4, 10.8],
  rows: {
    set: ['..bbb....bb.', '.b..........', '............', '.kkkk...kkkk', '..wiik..wiik', '..wii....ii.', '............', '............', '......1.....', '............', '.....lll....', '......l.....', '............'],
    smile: ['..bbb....bb.', '.b..........', '........kkkk', '.kkkk...kwwi', 'kk..kk..wiik', '........wiii', '.........ii.', '............', '......1.....', '...0.....0..', '....wwkkww..', '....lwwwwl..', '.....llll...'],
    yell: ['.b........b.', '.bbb....bbb.', '...bb..bb...', '.kkkk...kkkk', '..wiik..wiik', '...ii....ii.', '............', '......1.....', '............', '.....lll....', '....lkkkl...', '....lkkkl...', '.....lll....'],
    hurt: ['............', '....bb..bb..', '..bb......b.', '............', '............', '.kkkk...kkk.', '............', '............', '......1.....', '............', '.....lll....', '....lkkl....', '.....ll.....'],
    out: ['............', '............', '..bbb....bb.', '.b..........', '............', 'k....k..k..k', '.kkkk...kkk.', '............', '......1.....', '............', '.....lll....', '......l.....', '............'],
  },
};
// Shaved on the near side; the long side hangs over the far cheek and swings.
const cap = (plate, f, sway) => {
  const q = swung(f, sway);
  plate.group(INK, (g) => {
    g.form(HAIR[0], [f(-3, 5.2), f(-2.4, 9), f(-1.6, 12.6), f(2, 14), f(0, 16.6), f(-4, 16), f(-6.4, 12), f(-6.2, 7.6), f(-4.6, 5)]); g.form(HAIR[1], [f(-5.6, 13), f(-2, 15.4), f(-2.4, 12), f(-4, 8.4), f(-6, 8.4)], { inside: true });
  });
  plate.group(INK, (g) => {
    g.form(HAIR, [f(6.8, 9), f(8.2, 13), f(7, 17.6), q(3, 20.6, 0.3), q(-2, 21, 0.8), q(-6.4, 19, 1.1), f(-6.4, 14.4), f(-1.4, 14.2), f(1.2, 12.2), f(2.2, 13.4), f(4, 11.6)], { round: 0.8, curve: false }); g.curve(HAIR[4], [f(5.4, 17.6), f(2.4, 19.2), f(-2, 18.8)], [0.8, 0.4]); g.curve(HAIR[1], [f(5.4, 12), f(2, 15), f(-3, 16)], [0.45, 0.2]);
  });
  plate.group(INK, (g) => { g.limb([B[0], B[1]], f(-6, 11.6), f(6.4, 14), [0.9]); }); // goggles
  for (const [x, y, r] of [[1, 14.4, 2.4], [5.4, 14.4, 2]]) plate.group(INK, (g) => { g.ball([D[0], D[1], D[1], D[2]], f(x, y), r, 0.05); g.dab(WHITE, f(x + 0.4, y + 0.8), 1, 1); });
};
export const LOOSE = {
  bob: {
    chains: [[4.4, 13, -76], [7, 12, -72]].map(([x, y, a]) => ({ at: [x, y], n: 4, len: [4, 4.2, 4, 3.4], rest: [a, a - 10, a - 14, a - 6], k: [0.4, 0.2, 0.11, 0.08], g: 0.2, drag: 0.93, wind: 0.9 })),
    draw(plate, f, { pts }) { plate.group(INK, (g) => { strand(g, [HAIR[0], HAIR[1], HAIR[2]], pts[0], (u) => 2.4 * Math.sqrt(1.1 - u), { bias: -0.1, tip: 2 }); strand(g, HAIR, pts[1], (u) => 2.6 * Math.sqrt(1.06 - u), { bias: -0.02, tip: 3, lines: [[-0.4, HAIR[1], 0.1, 0.95], [0.4, HAIR[4], 0.1, 0.6, 0.55]] }); }); },
  },
  cap: { chains: [{ at: [-1, 16], n: 2, len: [3, 3], rest: [140, 150], k: [0.32, 0.2], g: 0.03, drag: 0.9, wind: 0.8 }], draw(plate, f, { sway }) { cap(plate, f, sway[0]); } },
  straps: { // two straps with steel ends on the back of the belt
    chains: [[-6.6, 0.4, 236, 5], [-4.4, -0.6, 250, 4]].map(([x, y, a, n], i) => ({ at: [x, y], n, len: 4.2, rest: [a, a + 10, a + 16, a + 18, a + 18], k: [0.2, 0.07, 0.04, 0.03, 0.02], g: 0.26, drag: 0.93 - i * 0.015 })),
    draw(plate, f, { pts }) { for (const q of [pts[1], pts[0]]) plate.group(INK, (g) => { strand(g, q === pts[0] ? A : [B[0], B[1], B[2]], q, () => 1, { bias: 0 }); const e = q[q.length - 1]; g.limb([CC[0], CC[1], CC[2]], mixp(q[q.length - 2], e, 0.6), e, [1.3]); }); },
  },
  jacket: { // at: shoulders and collar
    chains: [[-7.4, 11], [-3.4, 11], [6.4, 11], [8.4, 11]].map(([x, y], i) => ({ at: [x, y], n: 2, len: [3, 3], rest: i < 2 ? -98 : -86, k: [0.3, 0.12], g: 0.22, drag: 0.88, wind: 0.8 })),
    draw(plate, f, { pts: [a, b, c, d], at }) {
      plate.group(INK, (g) => { g.form(A, [at[0], at[1], at[2], at[3], ...b, ...a.slice().reverse()], { bias: -0.06 }); g.curve(B[2], [at[2], at[3], ...b], 0.5); g.line(B[1], [a[2], b[2]], 0.6); });
      plate.group(INK, (g) => { g.form(A, [at[4], at[5], at[6], at[7], ...c, ...d.slice().reverse()], { bias: 0.06 }); g.curve(B[2], [at[6], at[7], ...c], 0.5); g.line(B[1], [c[2], d[2]], 0.6); });
    },
  },
};
function leg(plate, l, lead) {
  const d = shade(lead, 0.2);
  plate.group(INK, (g) => {
    wholeLeg(g, B, SPRINTER, l, d + 0.02);
    const n = angle(l.hip, l.knee), a = (q, w) => polar(mixp(l.hip, l.knee, q), n - 90, w);
    if (lead) { g.line(D[1], [a(0, 1), a(0.5, 1.8), a(1, 1.2)], 0.65); }
    g.line(B[0], [a(0.95, -3.6), a(0.86, 0)], 0.3);
  });
  plate.group(INK, (g) => { calf(g, B, SPRINTER, l, d, 1.1, 0.45, 1); const n = angle(l.knee, l.ankle), q = mixp(l.knee, l.ankle, 0.52); g.line(A[2], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.9); g.line(A[4], [polar(mixp(l.knee, l.ankle, 0.49), n + 90, 5), polar(mixp(l.knee, l.ankle, 0.49), n - 90, 5)], 0.35); });
  shoe(plate, l, B, 'boot', d + 0.05, B[3]);
}
function arm(plate, a, k, lead) {
  const d = shade(lead, 0.18);
  plate.group(INK, (g) => fore(g, SKIN, SPRINTER, a, d));
  plate.group(INK, (g) => { fore(g, B, SPRINTER, a, d, 1, 0.3); const n = angle(a.elbow, a.hand), q = mixp(a.elbow, a.hand, 0.36), o = mixp(a.elbow, a.hand, 0.7); g.line(D[1], [polar(q, n + 90, 5), polar(q, n - 90, 5)], 0.7); g.line(B[3], [polar(o, n + 90, 3), polar(o, n - 90, 3)], 0.4); });
  plate.group(INK, (g) => {
    upper(g, A, SPRINTER, a, d, 1.1); fore(g, A, SPRINTER, a, d, 1.2, 0, 0.3);
    const m = angle(a.sh, a.elbow); g.line(A[1], [polar(a.elbow, m + 100, 3), polar(a.elbow, m + 180, 1)], 0.35); g.line(B[2], [polar(mixp(a.sh, a.elbow, 0.1), m - 90, 1.6), polar(mixp(a.sh, a.elbow, 0.85), m - 90, 1.4)], 0.7);
  });
  fist(plate, a.hand, k, SPRINTER.hand * 1.08, B, d + 0.12);
}

// match is a burning match: where it is held, and how the flame leans.
const match = (plate, [x, y], lean) => {
  plate.group(INK, (g) => g.limb([SKIN[2], SKIN[3], SKIN[4]], [x, y], [x + 2, y + 6], [0.7, 0.6]));
  plate.group(SKIN[1], (g) => { g.form([SKIN[2], SKIN[3], SKIN[4], WHITE], [[x + 0.4, y + 7], [x + 1, y + 10], [x + 2 + lean, y + 14], [x + 3.8, y + 10], [x + 3.8, y + 7], [x + 2, y + 5.6]], { bias: 0.4 }); });
};

export function draw(plate, p) {
  const b = bones(p, SPRINTER), { t, len, shR, shL } = b, k = len / 24, front = p.front === 'R', head = (id) => plate.loose(id, b.head(0, 0), angle(b.head(0, 0), b.head(1, 0)), [], HEAD), q = 1 - p.tw * 0.2, w = SPRINTER.waist;
  if (p.swoosh) swoosh(plate, b, p.swoosh, [D[1], D[2], WHITE]);
  if (!front) arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), false); else arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), false);
  plate.loose('straps', p.hip, b.lean);
  leg(plate, b.R, false); leg(plate, b.L, true);
  neck(plate, SPRINTER, b);
  plate.group(INK, (g) => { // bare waist, with the lines of someone who trains
    g.form(SKIN, trunk(SPRINTER, b, p), { round: 0.3 });
    g.curve(SKIN[2], [t(1, 11 * k), t(0.8, 3)], 0.3); g.curve(SKIN[2], [t(3.4, 10 * k), t(3, 4)], 0.25); g.curve(SKIN[2], [t(-2, 10 * k), t(-1.8, 4)], 0.25); g.dab(SKIN[1], t(1, 4.6), 0.8, 0.9);
  });
  plate.group(INK, (g) => { // high belt of the tights
    g.form(B, [t(-w - 1.6, 2), t(w + 1.6, 2.2), t(w + 2.4, -4), t(-w - 2.4, -4)], { curve: false, bias: 0.05 }); g.line(D[1], [t(-7, 1.5), t(7, 1.6)], 0.5); g.line(CC[1], [t(-7, -0.6), t(7, -0.4)], 0.5); g.dab(CC[2], t(3.2, -0.4), 2.2, 2);
  });
  plate.group(INK, (g) => { // sports top
    g.form(CC, [t(-5.6 * q, 12.6 * k), t(-5.8 * q, 18 * k), t(-2.4, 21.4 * k), t(0, 20.4 * k), t(2.8, 21.4 * k), t(6.8, 17.6 * k), t(6.6, 14 * k), t(5.2, 12.2 * k)], { bias: 0, round: 0.7 }); g.line(D[1], [t(-6, 12.9 * k), t(6, 12.7 * k)], 0.5);
  });
  plate.loose('jacket', p.hip, b.lean, [add(shR, [-2.6, 0.4]), add(shR, [0.2, 3.6]), t(-2.2, len + 2), t(-2.8, 17 * k), add(shL, [2.6, 0.4]), add(shL, [-0.2, 3.6]), t(3, len + 2), t(6.2, 17.6 * k)]);
  plate.group(INK, (g) => { g.form(A, [t(-4, len + 1), t(-3.8, len + 4.6), t(-1.4, len + 4.4), t(-0.6, len + 1)], { curve: false }); g.form(A, [t(4.8, len + 1), t(4.4, len + 4), t(2.8, len + 3.8), t(2.2, len + 0.6)], { curve: false }); });
  head('bob'); face(plate, b.head, p.face, FACE, { brow: HAIR[1] }); ear(plate, b.head); head('cap');
  if (!front) arm(plate, b.aL, p.gL ?? angle(b.aL.elbow, p.hL), true); else arm(plate, b.aR, p.gR ?? angle(b.aR.elbow, p.hR), true);
  if (p.match) match(plate, ...p.match);
}
export const POSES = striker(SPRINTER, { hip: [-4, 41], sh: [2, 64], head: [1, 0, 2], hL: [20, 57], hR: [11, 67], fL: [18, 0, 0], fR: [-18, 0, 0], tw: 0.35 }, {
  lp1: { hL: [45, 66] },
  hp2: { hR: [57, 60] },
  lk0: { hip: [-4, 32], sh: [-8, 54], fL: [14, 6, 0] },
  lk1: { hip: [10, 17], sh: [-7, 32], head: [1, 0, 8], hL: [6, 40], hR: [-24, 12], fL: [52, 3, 14], fR: [18, 0, 0], tw: 0.1 },
  lk2: { hip: [0, 32], sh: [-3, 54], fL: [28, 3, 6] },
  alk: { hip: [6, 38], sh: [-6, 58], head: [1, 0, 6], hR: [-22, 54], fL: [51, 5, 0], fR: [8, 18, -30] },
  hk1: { hip: [3, 45], sh: [-8, 65], fL: [24, 42, 40] },
  hk2: { hip: [10, 45], sh: [-10, 57], head: [2, 0, 14], hL: [4, 62], hR: [-26, 46], fL: [58, 54, 80], fR: [2, 0, 0], swoosh: ['L', 64] },
  hk3: { hip: [6, 44], sh: [-6, 61], fL: [40, 28, 40] },
  win0: { hip: [0, 46], sh: [0, 70], hL: [19, 70], hR: [-12, 49], eL: -1, eR: -1, fL: [8, 0, 0], fR: [-6, 0, 0], tw: 0.1, face: 'smile' },
  win1: { hip: [0, 46], sh: [0, 70], head: [0, 0, 5], hL: [22, 88], hR: [-12, 49], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-6, 0, 0], tw: 0.1, face: 'smile', match: [[23, 91], 1] },
  intro0: { hip: [0, 46], sh: [0, 70], hL: [10, 51], hR: [-11, 50], eL: 1, eR: -1, fL: [8, 0, 0], fR: [-6, 0, 0], tw: 0.1, face: 'smile' },
  win2: { hip: [0, 46], sh: [0, 70], head: [1, 0, -4], hL: [15, 72], hR: [-13, 50], eL: -1, eR: -1, fL: [9, 0, 0], fR: [-7, 0, 0], tw: 0.15, face: 'smile' },
}, { // light on her feet
  stride: 11, bounce: 2.4, lift: 8, lean: 2, swing: 0.3,
  idle: (a, s, c) => { const beat = Math.max(0, s); return { hip: [c * 0.8, -beat * 1.6], sh: [-c * 0.8, -beat * 1.8], head: [beat * 0.5, 0, -beat * 2], hL: [c * 1.4, -s * 1.5], hR: [-c * 1.4, s * 1.4], fL: [0, beat * 1, beat * 6] }; },
});
// She strikes a match, watches it burn, and closes her fist on it.
POSES.fig0 = { ...POSES.stance, hL: [21, 67], hR: [8, 63], head: [1, 0, -6], tw: 0.25, face: 'smile', match: [[22, 70], -1] };
POSES.fig1 = { ...POSES.stance, hL: [24, 69], hR: [6, 62], head: [1, 0, -8], tw: 0.25, face: 'smile', match: [[25, 72], 1.6] };
export const FIDGET = [['fig0', 5], ['fig1', 5], ['fig0', 4], ['fig1', 6], ['fig0', 5], ['fig1', 5], ['fig0', 6], ['stance', 12]];
export const WIN = [['win0', 14], ['win1', 34], ['win2', 60]], TEMPO = 8;
