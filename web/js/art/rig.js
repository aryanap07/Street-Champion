// Drawing tools for the fighters. A pose is a handful of points; a fighter's draw function turns
// it into shapes that are shaded with a few hard-edged tones and inked group by group, straight
// at sprite resolution. The result is baked to indexed pixels once and then only blitted.
//
// Fighter space: x forward, y up, the ground at 0, one unit per pixel at scale 1.

const L = [0.42, 0.62, 0.66]; // light from the front, above and towards the viewer
const STEPS = [0.1, 0.42, 0.74, 0.95];

export const lerp = (a, b, t) => a + (b - a) * t;
export const mixp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const polar = (o, deg, r) => [o[0] + Math.cos((deg * Math.PI) / 180) * r, o[1] + Math.sin((deg * Math.PI) / 180) * r];
export const angle = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

// frame returns a function from local coordinates to fighter space.
export function frame(o, deg = 0, k = 1) {
  const c = Math.cos((deg * Math.PI) / 180) * k, s = Math.sin((deg * Math.PI) / 180) * k;
  return (x, y) => [o[0] + x * c - y * s, o[1] + x * s + y * c];
}

// joint finds the elbow or knee between a and b. bend is the side it points to. If b is out of
// reach the limb stretches, which reads as speed for the one frame it is seen.
export function joint(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.01;
  if (d >= l1 + l2) return mixp(a, b, l1 / (l1 + l2));
  const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * bend;
  return [a[0] + (dx * m) / d - (dy * h) / d, a[1] + (dy * m) / d + (dx * h) / d];
}

// smooth returns a closed Catmull-Rom curve through the points.
export function smooth(pts, n = 5) {
  const out = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [pts[(i + N - 1) % N], pts[i], pts[(i + 1) % N], pts[(i + 2) % N]];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  return out;
}

const tone = (nx, ny, nz, bias) => {
  const l = nx * L[0] + ny * L[1] + nz * L[2] + bias;
  let t = 0;
  while (t < 4 && l > STEPS[t]) t++;
  return t;
};
const pick = (ramp, t) => ramp[Math.min(ramp.length - 1, ramp.length === 5 ? t : Math.round((t * (ramp.length - 1)) / 4))];

export class Plate {
  constructor(w, h, ox, oy, scale = 1) {
    Object.assign(this, { w, h, ox, oy, scale });
    this.px = new Uint8Array(w * h);
    this.tmp = new Uint8Array(w * h);
  }
  toPixel([x, y]) { return [this.ox + x * this.scale, this.oy - y * this.scale]; }

  // group draws shapes that belong together, then inks their common outline.
  group(ink, draw) {
    this.tmp.fill(0);
    draw(this);
    const { w, h, px, tmp } = this;
    if (ink) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (tmp[i]) continue;
      if ((x > 0 && tmp[i - 1]) || (x < w - 1 && tmp[i + 1]) || (y > 0 && tmp[i - w]) || (y < h - 1 && tmp[i + w])) px[i] = ink;
    }
    for (let i = 0; i < px.length; i++) if (tmp[i]) px[i] = tmp[i];
  }

  // limb is a tapered, muscled cylinder from a to b with the given radii along it.
  limb(colors, a, b, radii, bias = 0) {
    const s = this.scale, [ax, ay] = this.toPixel(a), [bx, by] = this.toPixel(b);
    const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy || 1e-6, rm = Math.max(...radii) * s + 1, n = radii.length - 1;
    this.#box(Math.min(ax, bx) - rm, Math.min(ay, by) - rm, Math.max(ax, bx) + rm, Math.max(ay, by) + rm, (x, y) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / d2)), k = Math.min(n - 1, Math.floor(t * n));
      const r = (n ? lerp(radii[k], radii[k + 1], t * n - k) : radii[0]) * s;
      const nx = (x - ax - dx * t) / r, ny = (y - ay - dy * t) / r, q = nx * nx + ny * ny;
      return q > 1 ? 0 : pick(colors, tone(nx, -ny, Math.sqrt(1 - q), bias));
    });
  }
  ball(colors, c, r, bias = 0) { this.limb(colors, c, c, [r], bias); }

  // form is a filled outline shaded as if it bulged towards the viewer. round weighs the
  // vertical curvature: 0 shades like a cylinder, 1 like a ball.
  form(colors, pts, { curve = true, bias = 0, round = 0.5, flat = 0 } = {}) {
    const poly = (curve ? smooth(pts) : pts).map((p) => this.toPixel(p));
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw <= 0 || bh <= 0) return;
    const mask = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const cy = y0 + y + 0.5, hits = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [ax, ay] = poly[j], [bx, by] = poly[i];
        if ((ay > cy) !== (by > cy)) hits.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        for (let x = Math.max(0, Math.round(hits[k]) - x0); x < Math.min(bw, Math.round(hits[k + 1]) - x0); x++) mask[y * bw + x] = 1;
      }
    }
    const left = new Int16Array(bh).fill(-1), right = new Int16Array(bh), top = new Int16Array(bw).fill(-1), bot = new Int16Array(bw);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (mask[y * bw + x]) {
      if (left[y] < 0) left[y] = x;
      right[y] = x;
      if (top[x] < 0) top[x] = y;
      bot[x] = y;
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (!mask[y * bw + x]) continue;
      const u = ((x + 0.5 - left[y]) / (right[y] - left[y] + 1)) * 2 - 1, v = ((y + 0.5 - top[x]) / (bot[x] - top[x] + 1)) * 2 - 1;
      const nx = u * 0.92 * (1 - flat), ny = -v * 0.85 * round * (1 - flat), nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      this.tmp[(y0 + y) * this.w + x0 + x] = pick(colors, tone(nx, ny, nz, bias));
    }
  }

  // line draws over the current group only, so folds and seams never spill outside it.
  line(color, pts, r = 0.5) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = this.toPixel(pts[i]), [bx, by] = this.toPixel(pts[i + 1]), R = Math.max(0.5, r * this.scale);
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) + 1;
      for (let k = 0; k <= n; k++) {
        const x = lerp(ax, bx, k / n), y = lerp(ay, by, k / n);
        for (let j = Math.floor(y - R + 0.5); j < y + R; j++) for (let q = Math.floor(x - R + 0.5); q < x + R; q++) {
          if (q >= 0 && j >= 0 && q < this.w && j < this.h && this.tmp[j * this.w + q]) this.tmp[j * this.w + q] = color;
        }
      }
    }
  }
  // dab sets a w x h block of pixels of the group at a point, for eyes and other small features.
  dab(color, p, w = 1, h = 1, over = false) {
    const [x, y] = this.toPixel(p), s = this.scale;
    const X = Math.round(x - (w * s) / 2), Y = Math.round(y - (h * s) / 2);
    for (let j = Y; j < Y + Math.round(h * s); j++) for (let i = X; i < X + Math.round(w * s); i++) {
      if (i >= 0 && j >= 0 && i < this.w && j < this.h && (over || this.tmp[j * this.w + i])) this.tmp[j * this.w + i] = color;
    }
  }
  #box(x0, y0, x1, y1, f) {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, y1); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, x1); x++) {
        const c = f(x + 0.5, y + 0.5);
        if (c) this.tmp[y * this.w + x] = c;
      }
    }
  }
  // trim cuts the plate to its contents.
  trim() {
    const { w, h, px } = this;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x]) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 < 0) return { w: 1, h: 1, ox: 0, oy: 0, px: new Uint8Array(1) };
    const W = x1 - x0 + 1, Hh = y1 - y0 + 1, out = new Uint8Array(W * Hh);
    for (let y = 0; y < Hh; y++) out.set(px.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + W), y * W);
    return { w: W, h: Hh, ox: this.ox - x0, oy: this.oy - y0, px: out };
  }
}

// blendPose mixes two poses number by number. Words, such as the face, and parts described in
// different ways come from the nearer pose.
export function blendPose(a, b, t, top = true) {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, t);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => blendPose(v, b[i], t, false));
  if (a && b && typeof a === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    if (!top && Object.keys(a).join() !== Object.keys(b).join()) return t < 0.5 ? a : b;
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = k in a && k in b ? blendPose(a[k], b[k], t, false) : (t < 0.5 ? a[k] : b[k]);
    return out;
  }
  return t < 0.5 ? a : b;
}

// bakePose renders one pose. pose.spin turns the whole figure about [x, y] and pose.shift then
// moves it, for tumbles and falls.
export function bakePose(draw, pose, { w = 200, h = 150, ox = 92, oy = 138, scale = 1 } = {}) {
  const plate = new Plate(w, h, ox, oy, scale);
  if (pose.spin) {
    const [deg, cx, cy] = pose.spin, turn = frame(add([cx, cy], pose.shift ?? [0, 0]), deg), straight = plate.toPixel.bind(plate);
    plate.toPixel = (p) => straight(turn(p[0] - cx, p[1] - cy));
  }
  draw(plate, pose);
  return plate.trim();
}
