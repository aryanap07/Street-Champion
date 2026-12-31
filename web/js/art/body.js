// Anatomy shared by all fighters: where the joints are for a pose, and how arms, legs, trunk,
// hands and faces are built. Clothes and hair are each fighter's own business.
import { A, EYE, INK, LIP, PEN, SKIN, WHITE, add, angle, frame, joint, lerp, mixp, open, polar } from './rig.js';

// Poses are made for people of one height. grown makes a build with legs and a back that much longer,
// and stand fits a set of poses to it: heads stay as they are, which is what makes tall people
// look tall, and feet and fists keep their distance, because the rules count on it.
const grown = (legs, back, m) => ({ ...m, legs, back, thigh: m.thigh * legs, shin: m.shin * legs, upper: m.upper * back ** 0.6, fore: m.fore * back ** 0.6 });
export function stand(poses, m) {
  const out = {};
  for (const [name, p] of Object.entries(poses)) {
    const hip = p.hip[1] * m.legs, up = (q) => [q[0], hip + (q[1] - p.hip[1]) * m.back, ...q.slice(2)], foot = (q) => [q[0], q[1] * m.legs, ...q.slice(2)];
    out[name] = { ...p, hip: [p.hip[0], hip], sh: up(p.sh), hL: up(p.hL), hR: up(p.hR), fL: foot(p.fL), fR: foot(p.fR) };
  }
  return out;
}

// Half widths, bone lengths and muscle: one build for each fighter. Leg radii are
// [shin side, calf side] pairs.
const woman = { woman: true, thigh: 24, shin: 23, upper: 13.5, fore: 13, neck: 2.3, hand: 0.82, armU: [3.6, 3.3, 2.7], armL: [2.7, 3, 2.3, 1.9] };
// Vera: tall and square-shouldered, all leg. Lola: a dancer's waist and hips. Tess: small, and quick on
// strong legs. Noor: long, narrow and upright. Eden: straight and sturdy.
export const LANKY = grown(1.09, 1.03, { ...woman, sh: 8.4, hip: 3.5, chest: 6.9, waist: 4.4, armU: [3.9, 3.6, 2.8], armL: [2.8, 3.1, 2.4, 2], legU: [6.3, [6.4, 6.2], [5.4, 5.1], 3.9], legL: [3.8, [3.4, 4.8], [2.8, 3.6], 2.3] });
export const DANCER = grown(1, 0.95, { ...woman, sh: 7.4, hip: 4.2, chest: 7.1, waist: 4, legU: [7.4, [7.6, 7.2], [6.2, 5.9], 4.2], legL: [4.1, [3.6, 5.4], [2.8, 3.9], 2.2] });
export const SPRINTER = grown(0.94, 0.94, { ...woman, sh: 7.4, hip: 3.8, chest: 6.7, waist: 4.3, legU: [6.9, [7.2, 6.9], [6.1, 5.6], 4.2], legL: [4.1, [3.7, 5.3], [3, 4], 2.4] });
export const REGENT = grown(1.08, 1.02, { ...woman, sh: 7.7, hip: 3.7, chest: 6.9, waist: 4, neck: 2.2, armU: [3.5, 3.2, 2.6], armL: [2.6, 2.8, 2.2, 1.8], legU: [6.5, [6.8, 6.4], [5.6, 5.3], 4], legL: [3.9, [3.4, 4.9], [2.7, 3.6], 2.2] });
export const RIDER = grown(1.02, 0.98, { ...woman, sh: 7.8, hip: 3.7, chest: 6.8, waist: 4.3, legU: [6.8, [7, 6.6], [5.9, 5.5], 4.2], legL: [4.1, [3.7, 5.1], [3, 4], 2.5] });
// Adrian: lean, not an ounce to spare. Lucien: tall and narrow. Magnus: a barn door.
export const BOXER = grown(0.97, 0.97, {
  thigh: 24, shin: 23, upper: 14.5, fore: 14, sh: 10.2, hip: 3.8, chest: 9.5, waist: 5.5, neck: 3.4,
  legU: [6.8, [7.2, 6.8], [6, 5.6], 4.5], legL: [4.4, [3.9, 5.5], [3.3, 4.2], 2.7], armU: [5.2, [4.4, 5.2], 3.4], armL: [3.5, 4.5, 3.3, 2.5], hand: 1,
});
export const SURGEON = grown(1.06, 1.1, {
  thigh: 24, shin: 23, upper: 15, fore: 14.2, sh: 10.6, hip: 3.7, chest: 9.2, waist: 5.4, neck: 3.2,
  legU: [6.4, [6.8, 6.4], [5.7, 5.3], 4.2], legL: [4.1, [3.7, 5.2], [3.1, 4], 2.6], armU: [4.6, [4, 4.6], 3.2], armL: [3.3, 3.9, 3, 2.3], hand: 1,
});
export const GIANT = grown(1.12, 1.16, {
  thigh: 23, shin: 22, upper: 15.5, fore: 15.5, sh: 16, hip: 5.4, chest: 14.8, waist: 8.4, neck: 6,
  legU: [9.6, [10.6, 9.4], [9, 8], 6.2], legL: [6.2, [5.6, 8.2], [4.8, 6.4], 4], armU: [7.6, [7.2, 8.2], 5.4], armL: [5.8, 7.2, 5.8, 4.2], hand: 1.45,
});

// Heads are a touch larger than life, so that everybody can be told by their face in the middle of a fight.
export const HEAD = 1.06;
// bones finds the joints of a pose. A knee may touch the ground but not sink into it.
export function bones(p, m) {
  const lean = angle(p.hip, p.sh) - 90, t = frame(p.hip, lean), s = frame(p.sh, lean), len = Math.hypot(p.sh[0] - p.hip[0], p.sh[1] - p.hip[1]);
  const shR = s(lerp(-m.sh, -m.sh * 0.45, p.tw), -1.8), shL = s(lerp(m.sh, m.sh * 0.5, p.tw), -2.2);
  const leg = (h, foot, bend) => {
    const f = frame([foot[0], foot[1]], foot[2] ?? 0), ankle = f(-1, 5);
    let knee = joint(h, ankle, m.thigh, m.shin, bend);
    if (knee[1] < 6 && h[1] > 15) knee = [knee[0], 6];
    return { hip: h, knee, ankle, f };
  };
  const arm = (sh, hand, bend) => ({ sh, hand, elbow: joint(sh, hand, m.upper, m.fore, bend) });
  return {
    t, s, len, lean, shR, shL, R: leg(t(-m.hip, 0), p.fR, p.kR ?? 1), L: leg(t(m.hip, -0.6), p.fL, p.kL ?? 1),
    aR: arm(shR, p.hR, p.eR ?? -1), aL: arm(shL, p.hL, p.eL ?? -1),
    head: frame(add(s(lerp(0.6, 1.6, p.tw), 3), p.head), (p.head[2] ?? 0) + lean * 0.4, HEAD),
  };
}
// creased is how deep cloth folds; skin does not.
const creased = (c, m) => (c === SKIN ? 0 : m.woman ? 0.15 : 0.2);
export const shade = (lead, d = 0.2) => (lead ? 0 : -d);

export function thigh(g, c, m, l, d = 0, grow = 0) { g.limb(c, l.hip, l.knee, m.legU.map((r) => (Array.isArray(r) ? r.map((q) => q + grow) : r + grow)), d, creased(c, m)); }
export function calf(g, c, m, l, d = 0, grow = 0, from = 0, to = 1) {
  const at = (q) => { const k = q * (m.legL.length - 1), i = Math.min(m.legL.length - 2, Math.floor(k)), a = [m.legL[i]].flat(), b = [m.legL[i + 1]].flat(); return [0, 1].map((s) => lerp(a[s] ?? a[0], b[s] ?? b[0], k - i) + grow); };
  g.limb(c, mixp(l.knee, l.ankle, from), mixp(l.knee, l.ankle, to), [0, 1, 2, 3].map((i) => at(lerp(from, to, i / 3))), d, creased(c, m) * 0.8);
}
export function upper(g, c, m, a, d = 0, grow = 0, to = 1) { g.limb(c, a.sh, mixp(a.sh, a.elbow, to), m.armU.map((r) => (Array.isArray(r) ? r.map((q) => q + grow) : r + grow)), d, creased(c, m) * 1.3); }
export function fore(g, c, m, a, d = 0, grow = 0, from = 0, to = 1) {
  const r = m.armL, at = (q) => { const k = q * (r.length - 1), i = Math.min(r.length - 2, Math.floor(k)); return lerp(r[i], r[i + 1], k - i) + grow; };
  g.limb(c, mixp(a.elbow, a.hand, from), mixp(a.elbow, a.hand, to), [0, 1, 2, 3].map((i) => at(lerp(from, to, i / 3))), d, creased(c, m));
}
// wholeLeg and wholeArm draw a limb in one piece, with a crease at the joint in place of an outline.
export function wholeLeg(g, c, m, l, d = 0, grow = 0) {
  calf(g, c, m, l, d - 0.05, grow); thigh(g, c, m, l, d, grow);
  const n = angle(l.hip, l.knee), s = angle(l.knee, l.ankle), r = m.legL[0], back = polar(l.knee, (n + s) / 2 - 90, r * 0.9);
  g.line(c[c.length > 5 ? 1 : 0], [back, polar(l.knee, (n + s) / 2 - 90, -r * 0.1)], [0.5, 0.2]);
  g.curve(c[c.length > 5 ? 2 : 1], [polar(l.knee, s + 120, r * 0.7), polar(l.knee, s + 40, r * 0.7), polar(l.knee, s - 30, r * 0.6)], [0.25, 0.5]);
  if (d >= 0) g.line(c[c.length - 2], [polar(mixp(l.hip, l.knee, 0.3), n + 90, r * 0.6), polar(mixp(l.hip, l.knee, 0.8), n + 90, r * 0.5)], [0.5, 0.2]);
  if (c === SKIN && !m.woman) { // the long muscles of the thigh, the drop above the knee, the edge of the calf
    const u = [m.legU[1]].flat()[0], th = (q, w) => polar(mixp(l.hip, l.knee, q), n + 90, u * w), ca = (q, w) => polar(mixp(l.knee, l.ankle, q), s - 90, r * w);
    g.curve(SKIN[2], [th(0.36, 0.1), th(0.66, 0), th(0.9, 0.42)], [0.5, 0.35]); g.curve(SKIN[2], [th(0.62, 0.52), th(0.84, 0.72), th(0.95, 0.4)], [0.25, 0.45]); g.line(SKIN[4], [th(0.7, 0.3), th(0.86, 0.42)], [0.6, 0.4]);
    g.curve(SKIN[2], [ca(0.12, 0.35), ca(0.4, 0.5), ca(0.56, 1.05)], [0.4, 0.5]); g.line(SKIN[2], [ca(0.6, 0.5), ca(0.95, 0.25)], [0.4, 0.2]);
  }
  g.line(c[c.length > 5 ? 2 : 0], [polar(mixp(l.knee, l.ankle, 0.22), s - 90, r * 0.1), polar(mixp(l.knee, l.ankle, 0.62), s - 90, r * 0.25)], [0.5, 0.15]);
}
export function wholeArm(g, c, m, a, d = 0) {
  fore(g, c, m, a, d - 0.04); upper(g, c, m, a, d);
  const n = angle(a.sh, a.elbow), s = angle(a.elbow, a.hand), r = m.armL[0];
  g.line(c[1], [polar(a.elbow, (n + s) / 2 + 90, r * 0.95), a.elbow], [0.45, 0.15]); g.line(c[2], [mixp(a.elbow, a.hand, 0.12), mixp(a.elbow, a.hand, 0.55)], [0.45, 0.15]);
}
// muscle marks where the shoulder ends and the biceps swells.
export function muscle(g, m, a, d = 0) {
  const n = angle(a.sh, a.elbow), s = angle(a.elbow, a.hand), at = mixp(a.sh, a.elbow, 0.5), r = m.armU[0];
  g.curve(SKIN[1], [polar(at, n - 104, r), polar(at, n - 50, r * 0.2), polar(mixp(a.sh, a.elbow, 0.42), n + 80, r * 0.5)], [0.6, 0.3]);
  for (const w of [0.42, -0.3]) g.curve(SKIN[2], [polar(a.sh, n + 90, r * w * 1.2), polar(mixp(a.sh, a.elbow, 0.24), n + 90, r * w), polar(mixp(a.sh, a.elbow, 0.44), n + 90, r * w * 0.3)], [0.2, 0.42]); // the three heads of the shoulder
  g.curve(SKIN[2], [polar(mixp(a.elbow, a.hand, 0.05), s + 90, r * 0.4), mixp(a.elbow, a.hand, 0.3), polar(mixp(a.elbow, a.hand, 0.62), s - 80, r * 0.35)], [0.45, 0.25]);
  g.line(SKIN[d < 0 ? 1 : 2], [polar(mixp(a.sh, a.elbow, 0.9), n + 80, r * 0.6), polar(mixp(a.sh, a.elbow, 0.62), n + 60, r * 0.2)], [0.5, 0.2]);
  if (d >= 0) { g.dab(SKIN[5], polar(mixp(a.sh, a.elbow, 0.16), n + 100, r * 0.4), r * 0.42, 1); g.dab(SKIN[5], polar(mixp(a.sh, a.elbow, 0.68), n + 96, r * 0.45), r * 0.3, 0.8); }
}

// fist is a closed hand; a is where the knuckles point.
export function fist(plate, hand, a, k, c = SKIN, d = 0) {
  const f = frame(hand, a, k);
  plate.group(INK, (g) => {
    g.form(c, [f(-2.8, 2.4), f(1.4, 3.5), f(4.1, 2.2), f(4, -2), f(1, -3.4), f(-2.8, -2)], { bias: d + 0.05 });
    for (const y of [1.4, -0.1, -1.6]) g.line(c[1], [f(2, y), f(4.3, y)], 0.22);
    g.line(c[1], [f(-1, -0.6), f(1.6, -1), f(2.2, -2.6)], 0.3);
  });
}
// palm is an open hand with the fingers along a.
export function palm(plate, hand, a, k, c = SKIN, d = 0) {
  const f = frame(hand, a, k);
  plate.group(INK, (g) => {
    g.form(c, [f(-2.6, 2), f(1, 2.8), f(3, 2.5), f(3, -2), f(0, -2.6), f(-2.6, -1.6)], { bias: d });
    for (const [y, l] of [[1.9, 6], [0.6, 6.8], [-0.7, 6.4], [-1.9, 5.2]]) g.limb(c, f(2, y), f(l, y * 1.25), [0.95, 0.75], d);
    g.limb(c, f(-0.6, 2), f(2.6, 4.8), [1, 0.8], d);
  });
}

// trunk is the bare upper body from the hips to the shoulders.
export function trunk(m, b, p) {
  const { t, len, shR, shL } = b, k = len / 24, w = m.waist, c = m.chest, q = lerp(1, 0.8, p.tw);
  if (m.woman) return [t(-w - 2, -3), t(-w - 1.6, 1), t(-w * q, 8 * k), t(-c * 0.86 * q, 14 * k), add(shR, [-2.2, 0]), add(shR, [0.4, 2.8]), t(-1.8, len + 2), t(2.4, len + 2), add(shL, [-0.4, 2.8]), add(shL, [2, 0]), t(c + 0.4, 16.6 * k), t(c - 0.6, 13.4 * k), t(w * 0.92, 8 * k), t(w + 1.8, 1), t(w + 2, -3)];
  return [t(-w - 0.6, -3), t(-w * q, 4 * k), t(-w * q - 1, 9 * k), t(-c * q, 16 * k), add(shR, [-3, 0.4]), add(shR, [0, 4.2]), t(-m.neck, len + 3), t(m.neck, len + 3), add(shL, [0, 4.2]), add(shL, [3, 0.4]), t(c * q + 0.4, 16 * k), t(w * q + 0.8, 9 * k), t(w * q, 4 * k), t(w + 0.6, -3)];
}
// chest models a bare male torso the way ink and four flat tones do it: the pectorals throw a hard
// shadow on the ribs, and the belly is six cobbles.
export function chest(g, m, b, p) {
  const { t, len } = b, k = len / 24, c = m.chest, mid = lerp(1.2, 3.4, p.tw), w = m.waist * 0.78, at = (x, y) => t(mid + x, y * k), S = SKIN;
  const L = c * lerp(0.94, 0.62, p.tw), R = c * lerp(1.06, 1.1, p.tw);
  g.form(S[2], [at(-R * 1.1, 15), at(-w * 1.15, 11), at(-w * 1.02, 5), at(-w * 0.8, 0), at(-w * 1.8, 0), at(-R * 1.4, 9)], { inside: true }); // the far flank
  g.form(S[2], [at(L, 17), at(L * 0.86, 12.6), at(L * 0.4, 11.4), at(0, 12), at(-R * 0.4, 11.4), at(-R * 0.86, 12.4), at(-R, 17)], { inside: true });
  g.form(S, [at(0.2, 21.4), at(L * 0.6, 22), at(L, 18.8), at(L * 0.9, 15), at(L * 0.42, 13), at(0.2, 14)], { bias: 0.1, round: 0.9, inside: true });
  g.form(S, [at(-0.2, 21.4), at(-R * 0.6, 22), at(-R, 18.8), at(-R * 0.9, 15), at(-R * 0.42, 13), at(-0.2, 14)], { bias: -0.02, round: 0.9, inside: true });
  g.curve(S[1], [at(L * 0.98, 16), at(L * 0.72, 13.2), at(L * 0.3, 12.8), at(0.2, 13.8)], [0.4, 0.55]); g.curve(S[1], [at(-R * 0.98, 16), at(-R * 0.72, 13), at(-R * 0.3, 12.8), at(-0.2, 13.8)], [0.4, 0.55]);
  g.line(S[1], [at(0, 21), at(0, 13.6)], 0.46); g.line(S[1], [at(0, 13), at(-0.3, 2)], 0.42);
  for (const [y, h] of [[10.2, 2.4], [7.2, 2.4], [4.3, 2.3]]) for (const s of [1, -1]) {
    const e = s > 0 ? w * 0.86 : w * 0.94, q = (x, v) => at(s * x, y + v);
    g.form(S[s > 0 ? 4 : 3], [q(0.6, h / 2), q(e, h / 2), q(e, -h / 2 + 0.3), q(0.6, -h / 2 + 0.3)], { curve: false, inside: true }); if (s > 0) g.dab(S[5], q(e * 0.55, h * 0.2), 1.4, 0.7);
    g.line(S[1], [q(0.4, -h / 2 - 0.2), q(e * 1.1, -h / 2 + 0.2)], [0.42, 0.25]);
  }
  g.curve(S[2], [at(w * 1.18, 12), at(w * 1.1, 7), at(w * 0.7, 0.6)], 0.42);
  for (const y of [11.4, 9.4]) g.line(S[1], [at(L * 0.98, y + 1.2), at(L * 0.7, y)], [0.35, 0.2]); // the ribs' own muscles
  g.curve(S[2], [at(1, 22.2), at(L * 0.5, 23), at(L * 0.95, 22.4)], 0.4); g.curve(S[2], [at(-1, 22.2), at(-R * 0.5, 23), at(-R * 0.95, 22.4)], 0.4);
}

// throat draws the neck into the group of the trunk, so that it grows out of the shoulders.
export function throat(g, m, b, d = m.woman ? -0.26 : -0.14) {
  g.limb(SKIN, b.s(0, 0), b.head(-0.6, 4), [m.neck * 1.3, m.neck, m.neck], d);
  g.form(SKIN[2], [b.head(-4, 5), b.head(3, 2.6), b.head(2.4, -0.6), b.head(-3, 0.4)], { inside: true });
}
export function neck(plate, m, b, d) { plate.group(INK, (g) => throat(g, m, b, d)); }

// Eyes, brows, nose and mouth, pixel by pixel: each fighter brings their own. k ink, b brow, w white,
// e the white of an eye, i iris, l lips, t eyelids, m paint or plaster, g gold, digits skin.
// face draws the head without hair: skull is its outline in head coordinates, from the back of the
// crown round the brow, nose and chin, cheek the shaded side of the jaw. rows holds the features
// for every mood, and from is where their upper left corner lies.
export function face(plate, f, mood, { skull, cheek, from = [-1, 10.4], round = 0.25, rows }, { brow = SKIN[0], lips = LIP, lids = SKIN[2], paint = WHITE, bias = 0.18, more = null } = {}) {
  const S = SKIN, to = (list) => list.map(([x, y]) => f(x, y));
  plate.group(INK, (g) => {
    g.form(S, to(skull), { round, bias });
    g.tint(to(cheek), -1);
    if (more) more(g, f);
    const key = { k: PEN, b: brow, w: SKIN[5], i: EYE, l: lips, t: lids, m: paint, g: 27, e: WHITE, 0: S[0], 1: S[1], 2: S[2], 3: S[3], 5: S[5] };
    g.stamp(rows[mood] ?? rows.set, f(...from), angle(f(0, 0), f(1, 0)), key);
  });
}
export function ear(plate, f, k = 1) { plate.group(INK, (g) => { g.form(SKIN, [f(-2.6 * k, 9 * k), f(-1.3 * k, 9.2 * k), f(-1 * k, 7.4 * k), f(-1.8 * k, 5.6 * k), f(-2.7 * k, 6.6 * k)], { bias: -0.05 }); g.line(SKIN[1], [f(-2 * k, 8.4 * k), f(-1.7 * k, 6.8 * k)], 0.25); }); }

// shoe follows the foot. style: 'boot' has a thick sole, 'heel' a slender one, 'bare' toes.
export function shoe(plate, l, c, style, d = 0, sole = INK) {
  const { f } = l;
  plate.group(INK, (g) => {
    if (style === 'heel') { g.form(c, [f(-4, 7), f(-0.4, 7.4), f(3, 5), f(8, 2.6), f(11, 1.4), f(10.6, 0), f(6, 0.2), f(1.4, 2.4), f(-2.4, 3.6)], { bias: d }); g.limb(c, f(-3.4, 4.6), f(-3.4, 0.4), [1.1, 0.6], d); } else if (style === 'bare') {
      g.form(c, [f(-4.4, 5.4), f(0, 7), f(4, 4.6), f(9, 2.6), f(11.4, 1.2), f(10.6, 0), f(-4, 0)], { bias: d }); g.line(c[1], [f(8.6, 1.6), f(10.6, 1.2)], 0.25); g.dab(c[2], f(-1.4, 4), 1, 0.8);
    } else {
      g.form(c, [f(-4.6, 7), f(2.2, 7.6), f(4.4, 5), f(9.6, 4), f(12.2, 2), f(12, 0), f(-4.8, 0)], { curve: true, bias: d });
      g.line(sole, [f(-5, 0.6), f(12.4, 0.6)], style === 'boot' ? 0.9 : 0.6); g.line(c[1], [f(3.4, 5), f(5, 2.4)], 0.3);
    }
  });
}

// swoosh is the smear that a fast limb leaves for a frame: unlined, in light tones. It is a blade
// along the arc through which the hand or foot came, turn degrees long.
export function swoosh(plate, b, [limb, turn], c = [A[3], A[4], WHITE]) {
  const leg = limb === 'L' || limb === 'R', l = b[limb], from = leg ? l.hip : l.sh, tip = leg ? l.f(5, 2.5) : l.hand, r = Math.hypot(tip[0] - from[0], tip[1] - from[1]), a = angle(from, tip);
  plate.group(0, (g) => {
    const blade = (col, out, thick, lag, end) => { const N = 14, A1 = [], B1 = []; for (let i = 0; i <= N; i++) { const q = i / N, t = a - turn * (1 - lag - q * (end - lag)), w = thick * Math.sin(Math.PI * Math.min(1, q ** 1.7 * 0.86 + 0.02)); A1.push(polar(from, t, r + out)); B1.unshift(polar(from, t, r + out - w)); } g.form(col, [...A1, ...B1], { curve: false }); };
    blade(c[0], 1, 4.4, 0, 0.8); blade(c[1], 1, 2, 0.1, 0.7);
  });
}

// locks draws strands of hair, or ribbons: each a list of points and a width.
export function locks(g, c, list, d = 0) {
  for (const [pts, w, bias = 0] of list) for (let i = 0; i + 1 < pts.length; i++) g.limb(c, pts[i], pts[i + 1], [lerp(w, w * 0.35, i / (pts.length - 1)), lerp(w, w * 0.35, (i + 1) / (pts.length - 1))], bias + d);
}

// strand draws a lock of hair, a ribbon or a strap along the points of a chain. wide gives its
// width from 0, the root, to 1, the tip; lines are finer strands along it: [side, colour, from, to].
export function strand(g, c, pts, wide, { bias = 0, round = 0.6, lines = [], tip = 0 } = {}) {
  const mid = open(pts), N = mid.length - 1, side = (i, o) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(N, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wide(i / N) * o; return [mid[i][0] - ((b[1] - a[1]) / d) * w, mid[i][1] + ((b[0] - a[0]) / d) * w]; };
  const L = [], R = [];
  for (let i = 0; i <= N; i += 2) { L.push(side(i, 1)); R.unshift(side(i, -1)); }
  if (tip) { const e = mid[N], f = mid[N - 3] ?? mid[0], d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1; L.push([e[0] + ((e[0] - f[0]) / d) * tip, e[1] + ((e[1] - f[1]) / d) * tip]); }
  g.form(c, [...L, ...R], { curve: false, bias, round });
  for (const [o, col, from = 0, to = 1, r = 0.45] of lines) { const run = []; for (let i = Math.round(from * N); i <= Math.round(to * N); i += 2) run.push(side(i, o)); if (run.length > 1) g.line(col, run, [r, r * 0.5]); }
}
// sheet draws cloth that hangs on chains, side by side from its near to its far edge. hem is the
// colour of the seam; scallop says how far the cloth sags between two folds.
export function sheet(g, c, chains, { bias = 0, round = 0.35, fold = c[0], hem = null, scallop = 1.2, top = [] } = {}) {
  const first = open(chains[0]), last = open(chains[chains.length - 1]).reverse(), tips = chains.map((q) => q[q.length - 1]), edge = [];
  tips.forEach((p, i) => { edge.push(p); const n = tips[i + 1]; if (!n) return; const d = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, q = chains[i], u = [p[0] - q[q.length - 2][0], p[1] - q[q.length - 2][1]], l = Math.hypot(...u) || 1; for (const k of [0.3, 0.7]) edge.push([lerp(p[0], n[0], k) + (u[0] / l) * scallop * Math.min(1, d / 5), lerp(p[1], n[1], k) + (u[1] / l) * scallop * Math.min(1, d / 5)]); });
  g.form(c, [...first, ...edge.slice(1, -1), ...last, ...top], { curve: false, bias, round });
  for (const q of chains.slice(1, -1)) g.curve(fold, q.slice(Math.min(1, q.length - 2)), [0.3, 0.55]);
  if (hem) g.line(hem, edge.map((p, i) => { const q = chains[Math.min(chains.length - 1, Math.floor(i / 3))]; return mixp(p, q[q.length - 2], 0.12); }), 0.5);
}
// swung adds up the parts of a sway that a point follows.
export const swung = (f, [dx, dy]) => (x, y, w = 1) => add(f(x, y), [dx * w, dy * w]);
