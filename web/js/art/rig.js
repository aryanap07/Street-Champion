// Drawing tools for the fighters. A pose is a handful of points; a fighter's draw function turns
// it into shapes that are shaded with a few hard-edged tones and inked group by group, straight
// at sprite resolution. The result is baked to indexed pixels once and then only blitted.
//
// Fighter space: x forward, y up, the ground at 0. One unit is a unit of the rules, and ZOOM pixels
// on the screen: the camera stands close, as it did in the years of the big sprites.
export const ZOOM = 1.2;

const L = [0.42, 0.62, 0.66]; // light from the front, above and towards the viewer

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

const tone = (nx, ny, nz, bias) => nx * L[0] + ny * L[1] + nz * L[2] + bias;
// The light at which each next colour begins, for ramps of every length.
const STEPS = [[], [], [0.42], [0.1, 0.74], [0.1, 0.42, 0.95], [0.1, 0.42, 0.74, 0.95], [-0.02, 0.24, 0.5, 0.75, 0.95]];
const pick = (ramp, l) => { const s = STEPS[ramp.length]; let t = 0; while (t < s.length && l > s[t]) t++; return ramp[t]; };

// A palette of 32 is split into these ramps, dark to light. Entry 0 is transparent, 1 the ink.
export const INK = 1, SKIN = [2, 3, 4, 5, 6, 7], HAIR = [8, 9, 10, 11, 12], A = [13, 14, 15, 16, 17], B = [18, 19, 20, 21, 22];
export const CC = [23, 24, 25], D = [26, 27, 28], WHITE = 29, EYE = 30, LIP = 31;
const RAMP = new Uint8Array(33), POS = new Uint8Array(33), RAMPS = [[0], [INK], SKIN, HAIR, A, B, CC, D, [WHITE], [EYE], [LIP]];
RAMPS.forEach((r, k) => r.forEach((c, i) => { RAMP[c] = k; POS[c] = i; }));
// Ink that stays ink whatever lies next to it: eyes and mouths.
export const PEN = 32; RAMP[PEN] = 1;

export class Plate {
  // fine draws everything that many times larger and reduces it at the end. Edges then fall
  // between the colours of a ramp, as an artist would place them by hand.
  // live figures are lit like people on a stage: what lies in front throws a shadow, and an outline
  // is only the darkest tone of what it surrounds.
  constructor(w, h, ox, oy, scale = 1, fine = 1, live = false) {
    this.live = live;
    Object.assign(this, { w: w * fine, h: h * fine, ox: ox * fine, oy: oy * fine, scale: scale * fine, fine });
    this.px = new Uint8Array(this.w * this.h);
    this.tmp = new Uint8Array(this.w * this.h);
    this.box = [this.w, this.h, -1, -1]; // the part of tmp in use
    this.used = [this.w, this.h, -1, -1]; // and of px
    this.parts = []; // finished layers, and between them the places of what moves by itself
    this.disc = [];
    const r = fine * 0.8;
    for (let y = -fine; y <= fine; y++) for (let x = -fine; x <= fine; x++) if (fine === 1 ? Math.abs(x) + Math.abs(y) === 1 : x * x + y * y <= r * r && (x || y)) this.disc.push([x, y]);
  }
  toPixel([x, y]) { return [this.ox + x * this.scale, this.oy - y * this.scale]; }
  #use(x0, y0, x1, y1) { const b = this.box; b[0] = Math.max(0, Math.min(b[0], x0)); b[1] = Math.max(0, Math.min(b[1], y0)); b[2] = Math.min(this.w - 1, Math.max(b[2], x1)); b[3] = Math.min(this.h - 1, Math.max(b[3], y1)); }

  // loose leaves a place for hair or cloth that is not part of the picture but hangs from it and
  // moves by itself (loose.js): between what is drawn before and after. o, a and k are the frame it
  // hangs from, pts other points it must know.
  loose(id, o, a, pts = [], k = 1) {
    this.#layer();
    const at = (q) => { const [x, y] = this.toPixel(q); return [(x - this.ox) / this.scale, (this.oy - y) / this.scale]; }, from = at(o);
    this.parts.push({ id, at: from, a: angle(from, at(polar(o, a, 10))), k, pts: pts.map(at) });
  }
  #layer() {
    if (this.used[2] < 0) return;
    this.parts.push({ img: this.take() });
    this.px = new Uint8Array(this.w * this.h);
  }
  // take returns what has been drawn, at its final size, and leaves the plate empty.
  take() {
    const { used, fine: n } = this;
    if (used[2] < 0) return { w: 1, h: 1, ox: 0, oy: 0, px: new Uint8Array(1) };
    const img = this.#cutOut();
    for (let y = Math.max(0, used[1] - n), e = Math.min(this.h - 1, used[3] + n); y <= e; y++) this.px.fill(0, y * this.w, (y + 1) * this.w);
    this.used = [this.w, this.h, -1, -1];
    return img;
  }

  // group draws shapes that belong together, then inks their common outline.
  group(ink, draw) {
    this.box = [this.w, this.h, -1, -1];
    draw(this);
    const { w, h, px, tmp, disc } = this, [x0, y0, x1, y1] = this.box;
    const u = this.used;
    u[0] = Math.min(u[0], x0 - 4); u[1] = Math.min(u[1], y0 - 4); u[2] = Math.max(u[2], x1 + 4); u[3] = Math.max(u[3], y1 + 4);
    if (ink) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (!tmp[i] || (x > 0 && tmp[i - 1] && x < w - 1 && tmp[i + 1] && y > 0 && tmp[i - w] && y < h - 1 && tmp[i + w])) continue;
      for (const [a, b] of disc) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && !tmp[Y * w + X]) px[Y * w + X] = ink; }
    }
    if (ink && this.live) { // the light comes from the front and above
      const n = this.fine, sx = -Math.round(n * 1.4), sy = Math.round(n * 2.7), at = sy * w + sx;
      for (let y = y0, ye = Math.min(y1, h - 1 - sy); y <= ye; y++) for (let x = Math.max(x0, -sx); x <= x1; x++) {
        const i = y * w + x, j = i + at, c = px[j];
        if (tmp[i] && c > INK && !tmp[j] && POS[c] > 0) px[j] = c - 1; // colours of a ramp follow each other
      }
    }
    for (let y = y0; y <= y1; y++) for (let i = y * w + x0, e = y * w + x1; i <= e; i++) if (tmp[i]) { px[i] = tmp[i]; tmp[i] = 0; }
  }

  // limb is a tapered, muscled cylinder from a to b. Its radii may be [left, right] pairs, seen
  // along the way from a to b.
  // folds is how deep cloth creases across it, deepest towards b.
  limb(colors, a, b, radii, bias = 0, folds = 0) {
    const s = this.scale, [ax, ay] = this.toPixel(a), [bx, by] = this.toPixel(b), flat = radii.map((r) => (Array.isArray(r) ? r : [r, r]));
    const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy || 1e-6, long = Math.sqrt(d2) / s, rm = Math.max(...flat.flat()) * s + 1, n = flat.length - 1;
    this.#box(Math.min(ax, bx) - rm, Math.min(ay, by) - rm, Math.max(ax, bx) + rm, Math.max(ay, by) + rm, (x, y) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / d2)), k = Math.max(0, Math.min(n - 1, Math.floor(t * n)));
      const side = (x - ax) * dy - (y - ay) * dx > 0 ? 0 : 1, u = t * n - k, e = u * u * (3 - 2 * u);
      const r = (n ? lerp(flat[k][side], flat[k + 1][side], e) : flat[0][side]) * s;
      const nx = (x - ax - dx * t) / r, ny = (y - ay - dy * t) / r, q = nx * nx + ny * ny;
      if (q > 1) return 0;
      let crease = 0;
      if (folds && this.live) { const v = (side ? 1 : -1) * Math.sqrt(q), z = (t * long) / 5.2 + v * 0.55 + Math.sin(t * long * 0.31 + ax * 0.02) * 0.6, f = z - Math.floor(z); crease = folds * (0.45 + 0.75 * t) * (f < 0.24 ? -1.6 : f < 0.5 ? 0.8 : 0); }
      return pick(colors, tone(nx, -ny, Math.sqrt(1 - q), bias + crease));
    });
  }
  ball(colors, c, r, bias = 0) { this.limb(colors, c, c, [r], bias); }

  // form is a filled outline shaded as if it bulged towards the viewer. round weighs the
  // vertical curvature: 0 shades like a cylinder, 1 like a ball. inside keeps to what the group
  // has drawn already.
  form(colors, pts, { curve = true, bias = 0, round = 0.5, flat = 0, inside = false } = {}) {
    const poly = (curve ? smooth(pts, this.fine > 1 ? 8 : 5) : pts).map((p) => this.toPixel(p));
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw <= 0 || bh <= 0) return;
    this.#use(x0, y0, x1, y1);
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
    const flatColor = Array.isArray(colors) ? 0 : colors, { tmp, w } = this;
    if (flatColor) {
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const i = (y0 + y) * w + x0 + x; if (mask[y * bw + x] && (!inside || tmp[i])) tmp[i] = flatColor; }
      return;
    }
    const left = new Int16Array(bh).fill(-1), right = new Int16Array(bh), top = new Int16Array(bw).fill(-1), bot = new Int16Array(bw);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (mask[y * bw + x]) {
      if (left[y] < 0) left[y] = x;
      right[y] = x;
      if (top[x] < 0) top[x] = y;
      bot[x] = y;
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = (y0 + y) * w + x0 + x;
      if (!mask[y * bw + x] || (inside && !tmp[i])) continue;
      const u = ((x + 0.5 - left[y]) / (right[y] - left[y] + 1)) * 2 - 1, v = ((y + 0.5 - top[x]) / (bot[x] - top[x] + 1)) * 2 - 1;
      const nx = u * 0.92 * (1 - flat), ny = -v * 0.85 * round * (1 - flat), nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      tmp[i] = pick(colors, tone(nx, ny, nz, bias));
    }
  }

  // tint moves what is drawn inside an outline along its ramps: -1 is one step into the shade.
  tint(pts, by, only = 0) {
    const { tmp, w } = this, was = tmp.slice(), box = [...this.box];
    this.form(255, pts, { inside: true });
    for (let y = box[1]; y <= box[3]; y++) for (let i = y * w + box[0], e = y * w + box[2]; i <= e; i++) if (tmp[i] === 255) {
      const c = was[i], r = RAMPS[RAMP[c]];
      tmp[i] = r.length > 1 && (!only || only.includes(c)) ? r[Math.max(0, Math.min(r.length - 1, POS[c] + by))] : c;
    }
    this.box = box;
  }

  // line draws over the current group only, so folds and seams never spill outside it. Its
  // radius may taper towards the end, given as a pair.
  line(color, pts, r = 0.5) {
    const [ra, rb] = Array.isArray(r) ? r : [r, r], N = pts.length - 1;
    for (let i = 0; i < N; i++) {
      const [ax, ay] = this.toPixel(pts[i]), [bx, by] = this.toPixel(pts[i + 1]);
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2) + 1;
      for (let k = 0; k <= n; k++) {
        const x = lerp(ax, bx, k / n), y = lerp(ay, by, k / n), R = Math.max(0.5, lerp(ra, rb, (i + k / n) / N) * this.scale);
        for (let j = Math.floor(y - R + 0.5); j < y + R; j++) for (let q = Math.floor(x - R + 0.5); q < x + R; q++) {
          if (q >= 0 && j >= 0 && q < this.w && j < this.h && this.tmp[j * this.w + q]) this.tmp[j * this.w + q] = color;
        }
      }
    }
  }
  curve(color, pts, r) { this.line(color, open(pts), r); }
  // dab sets a w x h block of pixels of the group at a point, for eyes and other small features.
  dab(color, p, w = 1, h = 1, over = false) {
    const [x, y] = this.toPixel(p), s = this.scale;
    const X = Math.round(x - (w * s) / 2), Y = Math.round(y - (h * s) / 2);
    if (over) this.#use(X, Y, X + w * s, Y + h * s);
    for (let j = Y; j < Y + Math.round(h * s); j++) for (let i = X; i < X + Math.round(w * s); i++) {
      if (i >= 0 && j >= 0 && i < this.w && j < this.h && (over || this.tmp[j * this.w + i])) this.tmp[j * this.w + i] = color;
    }
  }
  // stamp places single pixels of the finished picture, where a shape would be too coarse: rows of
  // letters, whose colours are in key, turned with the figure in whole pixels.
  stamp(rows, p, deg, key) {
    const n = this.fine, [X, Y] = this.toPixel(p), bx = Math.floor(X / n), by = Math.floor(Y / n);
    const [ax, ay] = this.toPixel([0, 0]), [cx, cy] = this.toPixel(polar([0, 0], deg, 1)), len = Math.hypot(cx - ax, cy - ay), c = (cx - ax) / len, s = (cy - ay) / len;
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (!key[ch]) return;
      const x = (bx + Math.round(i * c - j * s)) * n, y = (by + Math.round(i * s + j * c)) * n;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h || !this.tmp[(y + (n >> 1)) * this.w + x + (n >> 1)]) return;
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) this.tmp[(y + b) * this.w + x + a] = key[ch];
    }));
  }
  #box(x0, y0, x1, y1, f) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(this.w - 1, Math.ceil(x1)); y1 = Math.min(this.h - 1, Math.ceil(y1));
    if (x1 < x0 || y1 < y0) return;
    this.#use(x0, y0, x1, y1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const c = f(x + 0.5, y + 0.5);
        if (c) this.tmp[y * this.w + x] = c;
      }
    }
  }
  // cutOut brings what is drawn down to its size and cuts it out. Of the fine points under one
  // pixel the most frequent ramp wins, and their mean its shade.
  #cutOut() {
    const { w, h, px, fine: n, used } = this, num = new Int32Array(RAMPS.length), sum = new Int32Array(RAMPS.length), all = n * n;
    const X0 = Math.max(0, Math.floor(used[0] / n)), Y0 = Math.max(0, Math.floor(used[1] / n)), W = Math.min(w / n - 1, Math.floor(used[2] / n)) - X0 + 1, Hh = Math.min(h / n - 1, Math.floor(used[3] / n)) - Y0 + 1, out = new Uint8Array(W * Hh);
    let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const o = (y + Y0) * n * w + (x + X0) * n, first = px[o];
      let same = true, c = first;
      for (let j = 0; j < n && same; j++) for (let i = o + j * w, e = i + n; i < e; i++) if (px[i] !== first) { same = false; break; }
      if (!same) {
        num.fill(0); sum.fill(0);
        for (let j = 0; j < n; j++) for (let i = o + j * w, e = i + n; i < e; i++) { const q = px[i], r = RAMP[q]; num[r]++; sum[r] += POS[q]; }
        if (num[0] * 2 > all) continue;
        let best = 0;
        for (let r = 2; r < num.length; r++) if (num[r] > (best ? num[best] : 0)) best = r;
        if (!best || num[1] * 100 > (all - num[0]) * 56) c = INK;
        else { const ramp = RAMPS[best], dark = (num[1] / (all - num[0])) * (ramp.length - 0.4); c = ramp[Math.max(0, Math.round(sum[best] / num[best] - dark))]; }
      }
      if (!c) continue;
      out[y * W + x] = c;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return { w: 1, h: 1, ox: 0, oy: 0, px: new Uint8Array(1) };
    if (this.live) soften(out, W, Hh);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) cut.set(out.subarray((y0 + y) * W + x0, (y0 + y) * W + x0 + cw), y * cw);
    return { w: cw, h: ch, ox: this.ox / n - X0 - x0, oy: this.oy / n - Y0 - y0, px: cut };
  }
  // trim gives the finished picture: one image, or with loose parts a list of layers and places.
  trim() {
    if (!this.parts.length) return this.take();
    this.#layer();
    const imgs = this.parts.flatMap((p) => (p.img ? [p.img] : [])), ox = Math.max(...imgs.map((i) => i.ox)), oy = Math.max(...imgs.map((i) => i.oy));
    return { ox, oy, w: ox + Math.max(...imgs.map((i) => i.w - i.ox)), h: oy + Math.max(...imgs.map((i) => i.h - i.oy)), parts: this.parts };
  }
}

// soften turns ink into the darkest tone of what it runs along, and one step lighter where it lies
// inside the figure. Only between two materials that are dark already does it stay black.
function soften(px, w, h) {
  const was = px.slice(), num = new Uint8Array(RAMPS.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x;
    if (was[o] === PEN) { px[o] = INK; continue; }
    if (was[o] !== INK) continue;
    num.fill(0); let best = 0, edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h) continue;
      const c = was[o + j * w + i];
      if (!c) { if (!i || !j) edge = true; continue; }
      const k = RAMP[c]; if (k < 2 || RAMPS[k].length < 3) continue;
      num[k] += i && j ? 1 : 2; if (num[k] > num[best]) best = k;
    }
    if (best) px[o] = RAMPS[best][edge || RAMPS[best].length < 5 ? 0 : best === 2 ? 1 : 0];
  }
}

// open is a smooth line through the points, without closing it.
export function open(pts) {
  const p = [pts[0], ...pts, pts[pts.length - 1]], out = [];
  for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < 6; k++) {
    const t = k / 6, [a, b, d, e] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t ** 3)));
  }
  out.push(pts[pts.length - 1]);
  return out;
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
export function bakePose(draw, pose, { w = 200, h = 150, ox = 92, oy = 138, scale = ZOOM } = {}) {
  const plate = new Plate(...[w, h, ox, oy].map((n) => Math.ceil(n * scale)), scale, 3, true);
  if (pose.spin) {
    const [deg, cx, cy] = pose.spin, turn = frame(add([cx, cy], pose.shift ?? [0, 0]), deg), straight = plate.toPixel.bind(plate);
    plate.toPixel = (p) => straight(turn(p[0] - cx, p[1] - cy));
  }
  draw(plate, pose);
  return plate.trim();
}
