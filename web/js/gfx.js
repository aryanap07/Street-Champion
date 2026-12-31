// The "video hardware": a 384x224 screen of palette indices and a palette RAM of 64 banks of 16
// colours with 5 bits per channel. Everything on screen goes through it, so fades, flashes, water
// and candlelight are palette changes, as they were on the machines this imitates.
export const W = 384, H = 224;
export const BANKS = 64;

export class Video {
  constructor() {
    this.px = new Uint16Array(W * H);
    this.pal = new Uint16Array(BANKS * 16);      // 0bbbbbgggggrrrrr
    this.rgba = new Uint32Array(BANKS * 16);
    this.out = new Uint32Array(W * H);
    this.bytes = new Uint8ClampedArray(this.out.buffer);
    this.fade = 0;       // 0 full brightness .. 16 black
    this.whiten = 0;     // 0 .. 16 white
    this.dim = 0;        // 0 .. 16 darkens the scenery only: the crowd's banks and the stage's
    this.ox = 0; this.oy = 0;                    // screen shake, applied by the output stage
    this.down = 0;       // everything is drawn this much lower, while the camera looks up
    this.clip = [0, 0, W, H];
  }
  // setBank loads up to 16 '#rrggbb' or packed colours. Entry 0 of a sprite bank is transparent.
  setBank(bank, colors, from = 0) {
    colors.forEach((c, i) => { this.pal[bank * 16 + from + i] = typeof c === 'string' ? pack(c) : c; });
  }
  setClip(x0 = 0, y0 = 0, x1 = W, y1 = H) { this.clip = [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(H, y1)]; }

  clear(c) { this.px.fill(c); }
  rect(x, y, w, h, c) {
    const [cx0, cy0, cx1, cy1] = this.clip;
    x |= 0; y = (y | 0) + this.down;
    const x0 = Math.max(cx0, x), x1 = Math.min(cx1, x + w), y1 = Math.min(cy1, y + h);
    if (x0 >= x1) return;
    for (let j = Math.max(cy0, y); j < y1; j++) this.px.fill(c, j * W + x0, j * W + x1);
  }
  plot(x, y, c) {
    const [cx0, cy0, cx1, cy1] = this.clip;
    x |= 0; y = (y | 0) + this.down;
    if (x >= cx0 && x < cx1 && y >= cy0 && y < cy1) this.px[y * W + x] = c;
  }
  // mesh draws every other pixel, the usual stand-in for transparency.
  mesh(x, y, w, h, c) {
    const [cx0, cy0, cx1, cy1] = this.clip;
    x |= 0; y = (y | 0) + this.down;
    for (let j = Math.max(cy0, y); j < Math.min(cy1, y + h); j++) {
      for (let i = Math.max(cx0, x); i < Math.min(cx1, x + w); i++) if ((i + j) & 1) this.px[j * W + i] = c;
    }
  }
  // sprite blits an indexed image {w, h, ox, oy, px}. Its pixel value v uses palette bank + (v >> 4).
  // solid paints every opaque pixel in one colour (shadows and hit flashes).
  sprite(img, x, y, bank, { flip = false, solid = -1, mesh = false } = {}) {
    const [cx0, cy0, cx1, cy1] = this.clip, { w, h, px } = img;
    const left = (x | 0) + (flip ? -(w - 1 - img.ox) : -img.ox), top = (y | 0) + this.down - img.oy;
    const y0 = Math.max(cy0, top), y1 = Math.min(cy1, top + h), x0 = Math.max(cx0, left), x1 = Math.min(cx1, left + w);
    const base = bank * 16;
    for (let j = y0; j < y1; j++) {
      const row = (j - top) * w;
      for (let i = x0; i < x1; i++) {
        const v = px[row + (flip ? w - 1 - (i - left) : i - left)];
        if (v === 0 || (mesh && (i + j) & 1)) continue;
        this.px[j * W + i] = solid >= 0 ? solid : base + v;
      }
    }
  }
  // layer copies a background image, w wide and repeating if wrap is set. Pixels hold bank*16+colour.
  layer(img, scroll, y, wrap = false) {
    const { w, h, px } = img, sx = Math.round(scroll);
    for (let j = 0; j < h; j++) {
      const t = y + j + this.down;
      if (t < 0 || t >= H) continue;
      for (let i = 0; i < W; i++) {
        let u = i + sx;
        if (wrap) u = ((u % w) + w) % w; else if (u < 0 || u >= w) continue;
        const v = px[j * w + u];
        if (v) this.px[t * W + i] = v;
      }
    }
  }
  // present converts the screen to RGBA through the palette, the fade and the shake.
  present() {
    const { pal, rgba, px, out, fade, whiten, dim } = this;
    for (let i = 0; i < pal.length; i++) {
      let r = pal[i] & 31, g = (pal[i] >> 5) & 31, b = (pal[i] >> 10) & 31;
      if (dim && (i >= 256 || (i >= 160 && i < 192))) { r = (r * (16 - dim)) >> 4; g = (g * (16 - dim)) >> 4; b = (b * (16 - dim)) >> 4; }
      if (fade) { r = Math.max(0, r - fade * 2); g = Math.max(0, g - fade * 2); b = Math.max(0, b - fade * 2); }
      if (whiten) { r = Math.min(31, r + whiten * 2); g = Math.min(31, g + whiten * 2); b = Math.min(31, b + whiten * 2); }
      rgba[i] = 0xff000000 | ((b << 3) | (b >> 2)) << 16 | ((g << 3) | (g >> 2)) << 8 | ((r << 3) | (r >> 2));
    }
    const { ox, oy } = this;
    if (!ox && !oy) for (let i = 0; i < px.length; i++) out[i] = rgba[px[i]];
    else {
      for (let y = 0; y < H; y++) {
        const sy = Math.min(H - 1, Math.max(0, y + oy));
        for (let x = 0; x < W; x++) out[y * W + x] = rgba[px[sy * W + Math.min(W - 1, Math.max(0, x + ox))]];
      }
    }
    return this.bytes;
  }
}

export function pack(hex) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 19) & 31) | (((n >> 11) & 31) << 5) | (((n >> 3) & 31) << 10);
}
export function unpack(c) { return [c & 31, (c >> 5) & 31, (c >> 10) & 31]; }
export function blend(a, b, t) {
  const p = unpack(typeof a === 'string' ? pack(a) : a), q = unpack(typeof b === 'string' ? pack(b) : b);
  const m = p.map((v, i) => Math.round(v + (q[i] - v) * t));
  return m[0] | (m[1] << 5) | (m[2] << 10);
}
// ramp interpolates n colours through the given stops.
export function ramp(n, ...stops) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / Math.max(1, n - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t));
    return blend(stops[k], stops[k + 1], t - k);
  });
}
// BAYER is the 4x4 ordered dither, thresholds 0..1.
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
