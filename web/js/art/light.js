// Light for the painted places. relight goes over a finished picture and puts it into shade, save
// where lamps and fires reach. It works on palette entries, with ordered dithering between one
// step of light and the next, and mixes new colours only while the stage has room for them.
import { BAYER, pack, unpack } from '../gfx.js';
import { STAGE_BASE } from './paint.js';

const ROOM = 250, STEP = 7; // colours a stage may use; steps of light from dark to full
// lights: [x, y, rx, ry, power, colour]. ambient: how much light there is without them. shade: the
// colour of the dark. s.air: the sky's own entries, which change with the hour and are lent to nothing
// else. keep: entries that shine by themselves or are animated.
export function relight(p, s, { ambient = 0.6, shade = '#100820', lights = [], keep = [], more = null }) {
  const dark = unpack(pack(shade)), glows = [...new Set(lights.map((l) => l[5]))], glow = glows.map((c) => unpack(pack(c))), same = new Set(keep), memo = new Map();
  const of = lights.map((l) => glows.indexOf(l[5])), sum = new Float32Array(glows.length), kept = [...keep, ...(s.air ?? [])].map((c) => c - STAGE_BASE);
  const mixed = (c, n, g) => { // the entry for colour c in n steps of light
    const key = (c - STAGE_BASE) * 256 + n * 16 + g + 1;
    if (memo.has(key)) return memo.get(key);
    const from = unpack(s.colors[c - STAGE_BASE]), k = n / STEP, lamp = g < 0 ? null : glow[g];
    const want = from.map((q, i) => { const lit = Math.min(1, k); let r = dark[i] * (1 - lit) * 0.75 + q * (0.25 + lit * 0.75) * (0.4 + lit * 0.6); if (lamp && k > 0.55) r += (k - 0.55) * lamp[i] * (0.2 + q / 31) * 0.55; return Math.max(0, Math.min(31, Math.round(r))); });
    let best = -1, d = 1e9;
    for (let i = 1; i < s.colors.length; i++) { if (kept.includes(i)) continue; const q = unpack(s.colors[i]), e = (q[0] - want[0]) ** 2 * 0.9 + (q[1] - want[1]) ** 2 * 1.4 + (q[2] - want[2]) ** 2 * 0.7; if (e < d) { d = e; best = i; } }
    if (d > 5 && s.colors.length < ROOM) best = s.colors.push(want[0] | (want[1] << 5) | (want[2] << 10)) - 1;
    memo.set(key, best + STAGE_BASE);
    return best + STAGE_BASE;
  };
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const o = y * p.w + x, c = p.px[o];
    if (!c || same.has(c)) continue;
    sum.fill(0);
    for (let i = 0; i < lights.length; i++) { const l = lights[i], u = (x - l[0]) / l[2]; if (u > 1 || u < -1) continue; const w = (y - l[1]) / l[3], d = u * u + w * w; if (d < 1) sum[of[i]] = Math.max(sum[of[i]], (1 - d) * l[4]) + Math.min(sum[of[i]], (1 - d) * l[4]) * 0.35; }
    let g = -1, all = ambient + (more ? more(x, y) : 0);
    for (let i = 0; i < sum.length; i++) { all += sum[i]; if (sum[i] > 0.02 && (g < 0 || sum[i] > sum[g])) g = i; }
    const t = Math.max(0, Math.min(1.7, all)) * STEP, n = Math.floor(t), step = t - n > BAYER[(y & 3) * 4 + (x & 3)] ? n + 1 : n;
    p.px[o] = mixed(c, step, g);
  }
  return p;
}
