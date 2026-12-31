// Drawing tools for the large portraits: flat shapes with hard edges, brush lines that swell and
// thin out, and eyes. The portraits themselves are drawn one by one in portraits.js.
import { EYE, INK, SKIN as S, WHITE, open } from './rig.js';

// A point given as [x, y, 1] is a corner; the outline is smooth through all others.
export const cut = (pts) => pts.flatMap((p) => (p[2] ? [[p[0], p[1]], [p[0], p[1]], [p[0], p[1]]] : [[p[0], p[1]]]));
// flat fills an outline with one colour, over what the group has drawn already.
export const flat = (g, c, pts) => g.form(c, cut(pts), { inside: true });
export const base = (g, c, pts) => g.form(c, cut(pts));
export const oval = (x, y, a, b = a, deg = 0) => Array.from({ length: 10 }, (_, i) => { const t = i * 0.6283, c = Math.cos(deg * 0.01745), s = Math.sin(deg * 0.01745), u = Math.cos(t) * a, v = Math.sin(t) * b; return [x + u * c - v * s, y + u * s + v * c]; });

// brush draws a line r wide at its thickest. a and b say how much of that is left at its ends.
export function brush(g, c, pts, r = 0.7, a = 0.15, b = 0.15) {
  const p = pts.length > 2 ? open(pts) : [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]], n = p.length - 1, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const q = p[Math.max(0, i - 1)], s = p[Math.min(n, i + 1)], dx = s[0] - q[0], dy = s[1] - q[1], d = Math.hypot(dx, dy) || 1, t = i / n;
    const w = r * (Math.sin(t * Math.PI) ** 0.7 * (1 - Math.max(a, b)) + a * (1 - t) + b * t + Math.max(a, b) * Math.sin(t * Math.PI) * 0.5);
    L.push([p[i][0] - (dy / d) * w, p[i][1] + (dx / d) * w]); R.unshift([p[i][0] + (dy / d) * w, p[i][1] - (dx / d) * w]);
  }
  g.form(c, [...L, ...R], { curve: false, inside: true });
}
// within lets draw paint only inside an outline.
export function within(g, pts, draw) {
  const was = g.tmp.slice(); draw();
  const now = g.tmp.slice(); g.tmp.set(was);
  g.form(254, cut(pts), { inside: true });
  for (let i = 0; i < now.length; i++) if (g.tmp[i] === 254) g.tmp[i] = now[i];
}
// turned draws with everything rotated by deg around x, y, then moved and scaled.
export function turned(p, deg, [x, y], [dx, dy], k, draw) {
  const was = p.toPixel, c = Math.cos(deg * 0.01745) * k, s = Math.sin(deg * 0.01745) * k;
  p.toPixel = (q) => was.call(p, [x + dx + (q[0] - x) * c - (q[1] - y) * s, y + dy + (q[0] - x) * s + (q[1] - y) * c]);
  draw();
  p.toPixel = was;
}

// A portrait can close its eyes for a blink.
export const gaze = { blink: false };
// air moves hair: what is further than y from the scalp, in the direction of reach, swings by up to
// amp when the phase goes round.
export const air = (y, reach, amp, phase, axis = 1) => (q) => { const d = Math.max(0, Math.min(1.5, (q[axis] - y) / reach)), a = amp * d ** 1.4 * Math.sin(phase * 6.2832 - d * 2.4); return [q[0] + a, q[1] + a * (axis ? 0.22 : 0.8)]; };

// at draws with 0, 0 moved to x, y, turned by deg and k times as large.
export function at(p, [x, y], deg, k, draw) { turned(p, deg, [0, 0], [x, y], k, draw); }
// see is an eye between two lines, both from left to right with five points and the same corners.
// wide opens it further or closes it; iris is [x, y, r]; fold is how far above the lid its crease
// runs, 0 for none. Lines are thin and the lower lid is only a shade, as on a real face.
export function see(g, { top, low, iris: [x, y, r], wide = 1, line = 0.8, fold = 1.8, lash = 0, lashes = [], shadow = 0, under = S[3], shut = false, dark = INK }) {
  const k = gaze.blink || shut ? 0 : wide, lid = low.map((q, i) => [q[0] + (top[i][0] - q[0]) * k, q[1] + (top[i][1] - q[1]) * k]), up = (d) => (q, i) => [q[0], q[1] + d * [0.35, 0.9, 1, 0.9, 0.35][i]];
  const brow = top.map((q, i) => [q[0], Math.max(q[1], lid[i][1])]).map(up(fold));
  if (shadow) flat(g, shadow, [...brow.map(up(0.7)), ...lid.slice().reverse()]);
  if (k) within(g, [[...lid[0], 1], ...lid.slice(1, 4), [...lid[4], 1], ...low.slice(1, 4).reverse()], () => {
    const c = [(top[0][0] + top[4][0]) / 2, y];
    base(g, WHITE, oval(c[0], c[1], 9, 8)); flat(g, S[5], oval(top[0][0], y, 1.6, 6)); flat(g, S[5], oval(top[4][0], y, 1.4, 6));
    flat(g, INK, oval(x, y, r, r * 1.04)); flat(g, EYE, oval(x, y - r * 0.12, r * 0.78, r * 0.8)); flat(g, INK, oval(x, y, r * 0.42, r * 0.46)); flat(g, WHITE, oval(x + r * 0.36, y + r * 0.42, r * 0.3, r * 0.3));
    brush(g, S[2], lid.map((q) => [q[0], q[1] - line * 0.9]), 0.6, 0.6, 0.6);
  });
  brush(g, dark, lid, line, 0.35, 0.35);
  for (const [i, dx, dy] of lashes) brush(g, dark, [lid[i], [lid[i][0] + dx * 0.5, lid[i][1] + dy * (k ? 0.7 : -0.1)], [lid[i][0] + dx, lid[i][1] + dy * (k ? 1 : -0.7)]], lash, 0.9, 0.1);
  if (k) brush(g, under, low, 0.45, 0.1, 0.1);
  if (fold) brush(g, S[3], brow, 0.45, 0.1, 0.1);
}
