// Sparks, dust and flashes. All are pictures drawn at load, played for a few frames.
import { FX } from './ui.js';
import { ZOOM } from './art/rig.js';

// burst is what a blow throws off for an instant: a small hot core and thin splinters of light of
// uneven length. n splinters reach out to r and have left the core at from; the last colour cools at the tips.
function burst(r, n, seed, colors, { core = 0, from = 0 } = {}) {
  const w = r * 2 + 1, px = new Uint8Array(w * w), rnd = (i) => { const q = Math.sin(seed * 91.7 + i * 47.3) * 9871.3; return q - Math.floor(q); };
  const dot = (x, y, c) => { const X = Math.round(r + x), Y = Math.round(r + y); if (X >= 0 && Y >= 0 && X < w && Y < w && (!px[Y * w + X] || px[Y * w + X] > c)) px[Y * w + X] = c; };
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd(i) * 0.8) / n) * 2 * Math.PI, end = r * (0.45 + 0.55 * rnd(i + 50)), start = from * r * (0.8 + 0.4 * rnd(i + 90));
    for (let d = start; d < end; d += 0.5) {
      const q = (d - start) / (end - start), c = colors[Math.min(colors.length - 1, Math.floor(q * colors.length))], thick = (1 - q) * (core ? 1.6 : 0.9);
      for (let o = -thick; o <= thick; o += 0.5) dot(Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o, c);
    }
  }
  for (let y = -core; y <= core; y++) for (let x = -core; x <= core; x++) if (x * x + y * y <= core * core) dot(x, y, x * x + y * y < core * core * 0.5 ? colors[0] : colors[1] ?? colors[0]);
  return { w, h: w, ox: r, oy: r, px };
}
// puff is dust off the ground: a low cloud of specks that spreads and thins out.
function puff(r, colors, thin) {
  const w = r * 2 + 1, px = new Uint8Array(w * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const dx = (x - r) / r, dy = ((y - r) / r) * 1.5, d = dx * dx + dy * dy, q = Math.sin(x * 12.98 + y * 78.23 + r) * 43758.5, n = q - Math.floor(q);
    if (d < 1 && n > thin + d * 0.45) px[y * w + x] = colors[Math.min(colors.length - 1, Math.floor((y / w + n * 0.4) * colors.length))];
  }
  return { w, h: w, ox: r, oy: r, px };
}

const light = [burst(8, 7, 1, [1, 2], { core: 3 }), burst(14, 9, 2, [1, 2, 3], { core: 2 }), burst(17, 9, 2, [2, 3, 4], { from: 0.45 }), burst(19, 9, 2, [3, 5], { from: 0.72 })];
const heavy = [burst(13, 9, 3, [1, 2], { core: 5 }), burst(24, 13, 4, [1, 2, 3], { core: 4 }), burst(29, 13, 4, [1, 2, 4], { from: 0.35 }), burst(32, 13, 4, [2, 3, 5], { from: 0.58 }), burst(34, 13, 4, [3, 5], { from: 0.78 })];
const guard = [burst(8, 6, 7, [1, 6], { core: 2 }), burst(12, 8, 8, [6, 7], { from: 0.4 }), burst(14, 8, 8, [7, 8], { from: 0.65 })];
const dust = [puff(4, [9, 10], 0.1), puff(6, [9, 10], 0.25), puff(8, [10, 11], 0.4), puff(9, [10, 11], 0.6), puff(10, [11], 0.75)];

const KINDS = {
  light: { frames: light, hold: 2 }, heavy: { frames: heavy, hold: 2 }, guard: { frames: guard, hold: 2 },
  tech: { frames: [burst(10, 9, 5, [1, 2], { core: 3 }), burst(18, 12, 6, [1, 2, 3], { from: 0.3 }), burst(24, 12, 6, [2, 3], { from: 0.55 }), burst(28, 12, 6, [3, 5], { from: 0.76 })], hold: 2 }, dust: { frames: dust, hold: 3 },
};

export class Effects {
  constructor() { this.list = []; this.chips = []; }
  add(kind, x, y, { vx = 0, vy = 0, flip = false } = {}) { this.list.push({ kind, x, y, vx, vy, flip, age: 0 }); }
  // burst throws chips: slivers of steel off the staff, sparks off an iron fist.
  burst(x, y, dir, n, colors, seed) {
    for (let i = 0; i < n; i++) {
      const a = ((seed * 7 + i * 37) % 100) / 100, b = ((seed * 13 + i * 61) % 100) / 100;
      this.chips.push({ x, y, vx: dir * (0.6 + a * 3.4), vy: 1.2 + b * 3.6, age: 0, life: 16 + Math.floor(a * 14), color: FX + colors[i % colors.length], size: b > 0.6 ? 2 : 1 });
    }
  }
  tick() {
    for (const e of this.list) { e.age++; e.x += e.vx; e.y += e.vy; }
    this.list = this.list.filter((e) => e.age < KINDS[e.kind].frames.length * KINDS[e.kind].hold);
    for (const c of this.chips) { c.age++; c.x += c.vx; c.y += c.vy; c.vy -= 0.24; if (c.y < 0) { c.y = 0; c.vy *= -0.3; c.vx *= 0.5; } }
    this.chips = this.chips.filter((c) => c.age < c.life);
  }
  // x is counted from the left wall and y up from the ground, both in units of the rules.
  draw(v, cam, ground) {
    for (const c of this.chips) v.rect(c.x * ZOOM - cam, ground - c.y * ZOOM - c.size, c.size, c.size, c.color);
    for (const e of this.list) { const k = KINDS[e.kind]; v.sprite(k.frames[Math.floor(e.age / k.hold)], e.x * ZOOM - cam, ground - e.y * ZOOM, 6, { flip: e.flip }); }
  }
}
