// Tools for the backgrounds. A Paint is a picture of palette entries; a Swatch hands out colours
// from the 256 entries that a stage may use and remembers which of them are animated.
import { BAYER, pack, ramp } from '../gfx.js';

export const STAGE_BASE = 256; // first palette entry of a stage
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export class Swatch {
  constructor() { this.colors = [0]; }
  // ramp allocates n colours through the stops and returns their entries, dark to light.
  ramp(n, ...stops) { return ramp(n, ...stops).map((c) => STAGE_BASE + this.colors.push(c) - 1); }
  add(...hex) { return hex.map((c) => STAGE_BASE + this.colors.push(pack(c)) - 1); }
}

export class Paint {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Uint16Array(w * h); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; }
  plot(x, y, c) { this.set(x, y, c); } // so that text can be painted
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : 0; }
  rect(x, y, w, h, c) { for (let j = Math.floor(y); j < y + h; j++) for (let i = Math.floor(x); i < x + w; i++) this.set(i, j, c); }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  // shade picks from a ramp with ordered dithering between neighbouring colours.
  shade(x, y, colors, t) {
    const v = Math.min(0.999, Math.max(0, t)) * (colors.length - 1), k = Math.floor(v);
    this.set(x, y, colors[v - k > BAYER[(y & 3) * 4 + (x & 3)] ? k + 1 : k]);
  }
  gradient(x, y, w, h, colors, f = (u, v) => v) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.shade(x + i, y + j, colors, f(i / w, j / h, x + i, y + j));
  }
  // poly fills an outline. fill is a colour or a function of position.
  poly(pts, fill) {
    const ys = pts.map((p) => p[1]), f = typeof fill === 'function' ? fill : null;
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[j], [bx, by] = pts[i];
        if ((ay > cy) !== (by > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) { if (f) f(x, y); else this.set(x, y, fill); }
    }
  }
  disc(cx, cy, rx, ry, fill) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
      if (u * u + v * v < 1) { if (typeof fill === 'function') fill(x, y, u, v); else this.set(x, y, fill); }
    }
  }
  // box is a lit crate-like block: light top and left edges, dark bottom and right ones.
  box(x, y, w, h, [dark, mid, light]) {
    this.rect(x, y, w, h, mid);
    this.rect(x, y, w, 1, light); this.rect(x, y, 1, h, light);
    this.rect(x, y + h - 1, w, 1, dark); this.rect(x + w - 1, y, 1, h, dark);
  }
  // column shades a vertical cylinder.
  column(x, y, w, h, colors) {
    this.gradient(x, y, w, h, colors, (u) => 1 - Math.abs(u - 0.68) * 1.5);
  }
  // stamp puts a sprite here; map gives the colour for each of its values.
  stamp(img, x, y, map) {
    for (let j = 0; j < img.h; j++) for (let i = 0; i < img.w; i++) { const c = map[img.px[j * img.w + i]]; if (c) this.set(x - img.ox + i, y - img.oy + j, c); }
  }
  // glow lights up what is around a lamp or a neon tube: colours, near to far, over a given radius.
  glow(cx, cy, r, colors, on = () => true) {
    this.disc(cx, cy, r, r, (x, y, u, v) => { const d = Math.sqrt(u * u + v * v) * colors.length, k = Math.floor(d); if (on(this.get(x, y)) && d - k < BAYER[(y & 3) * 4 + (x & 3)] + 0.35 && ((x + y) & 1 || k === 0)) this.set(x, y, colors[Math.min(k, colors.length - 1)]); });
  }
}
