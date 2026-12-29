// Sparks, dust and flashes. All are pictures drawn at load, played for a few frames.
import { FX } from './ui.js';

// star draws a jagged burst with n points; inner and outer radius in pixels.
function star(size, layers) {
  const w = size * 2 + 1, px = new Uint8Array(w * w);
  for (const { n, r, q, color, turn = 0, skew = 1, hole = 0 } of layers) {
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const dx = (x - size) / skew, dy = y - size, d = Math.hypot(dx, dy), a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1 + turn) * n;
      const f = Math.abs((a % 1) * 2 - 1), k = Math.floor(a) % 2 ? 1 : 0.68;
      if (d < q + (r * k - q) * (1 - f) ** 1.7 && d >= hole) px[y * w + x] = color;
    }
  }
  return { w, h: w, ox: size, oy: size, px };
}
function ring(r, th, color, inner) {
  const w = r * 2 + 3, px = new Uint8Array(w * w), c = r + 1;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - c, (y - c)); if (d <= r && d > r - th) px[y * w + x] = d > r - th * 0.5 ? color : inner; }
  return { w, h: w, ox: c, oy: c, px };
}
function puff(r, colors, bite) {
  const w = r * 2 + 3, px = new Uint8Array(w * w), c = r + 1;
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - c, y - c) / r, e = Math.hypot(x - c - bite, y - c + bite) / r;
    if (d <= 1 && (bite === 0 || e > 0.7)) px[y * w + x] = colors[Math.min(colors.length - 1, Math.floor((1 + (x - c - (y - c)) / r / -1.6) * colors.length * 0.5))];
  }
  return { w, h: w, ox: c, oy: c, px };
}

const light = [
  star(10, [{ n: 6, r: 10, q: 4, color: 3 }, { n: 6, r: 7, q: 3, color: 1 }]),
  star(17, [{ n: 8, r: 17, q: 5, color: 4 }, { n: 8, r: 14, q: 4, color: 2 }, { n: 8, r: 9, q: 3, color: 1 }]),
  star(19, [{ n: 8, r: 19, q: 4, color: 4, hole: 5 }, { n: 8, r: 15, q: 4, color: 2, hole: 6 }]),
  star(20, [{ n: 8, r: 20, q: 2, color: 5, hole: 12 }, { n: 8, r: 17, q: 2, color: 3, hole: 12 }]),
];
const heavy = [
  star(16, [{ n: 5, r: 16, q: 8, color: 3 }, { n: 5, r: 12, q: 7, color: 1 }]),
  star(30, [{ n: 10, r: 30, q: 9, color: 4 }, { n: 10, r: 25, q: 8, color: 2 }, { n: 10, r: 17, q: 7, color: 1 }]),
  star(34, [{ n: 10, r: 34, q: 9, color: 5, turn: 0.02 }, { n: 10, r: 30, q: 9, color: 3, turn: 0.02 }, { n: 10, r: 23, q: 8, color: 2, turn: 0.02, hole: 7 }]),
  star(36, [{ n: 10, r: 36, q: 6, color: 5, hole: 14, turn: 0.03 }, { n: 10, r: 31, q: 6, color: 3, hole: 15, turn: 0.03 }]),
  star(37, [{ n: 10, r: 37, q: 3, color: 5, hole: 25, turn: 0.04 }]),
];
const guard = [ring(7, 4, 7, 6), ring(11, 4, 7, 1), ring(14, 3, 8, 6), ring(16, 2, 8, 7)];
const dust = [puff(3, [11, 10, 9], 0), puff(5, [11, 10, 9], 0), puff(6, [11, 10, 9], 2), puff(6, [11, 10], 3), puff(5, [11], 3)];

const KINDS = {
  light: { frames: light, hold: 2 }, heavy: { frames: heavy, hold: 2 }, guard: { frames: guard, hold: 2 },
  tech: { frames: [ring(8, 5, 2, 1), ring(16, 5, 3, 2), ring(23, 3, 4, 3), ring(28, 2, 5, 4)], hold: 2 }, dust: { frames: dust, hold: 3 },
};

export class Effects {
  constructor() { this.list = []; this.chips = []; }
  add(kind, x, y, { vx = 0, vy = 0, flip = false } = {}) { this.list.push({ kind, x, y, vx, vy, flip, age: 0 }); }
  // burst throws chips: drops of water off the pole, crumbs of wax off a forearm.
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
  // draw uses arena coordinates: x from the left wall, y up from the ground.
  draw(v, cam, ground) {
    for (const c of this.chips) v.rect(c.x - cam, ground - c.y - c.size, c.size, c.size, c.color);
    for (const e of this.list) { const k = KINDS[e.kind]; v.sprite(k.frames[Math.floor(e.age / k.hold)], e.x - cam, ground - e.y, 6, { flip: e.flip }); }
  }
}
