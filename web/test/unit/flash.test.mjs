// Flashing pictures can harm people with photosensitive epilepsy. The usual limit is three
// flashes in any second over a quarter of the central field of view. A flash is a pair of opposite
// changes of a tenth in relative luminance. The view is a 128x75 window at every place on the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WEB, newSim } from '../helpers.mjs';
import { Video, W, H } from '../../js/gfx.js';
import { loadPalettes } from '../../js/ui.js';
import { ROSTER } from '../../js/sim.js';
import { portrait } from '../../js/art/portraits.js';
import { FightView } from '../../js/fight.js';
import { LocalMatch } from '../../js/local.js';
import { createBot } from '../../js/bot.js';

const json = (n) => JSON.parse(readFileSync(`${WEB}data/${n}.json`)), data = { rules: json('rules'), characters: ROSTER.map(json) };
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.03928 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

export function meter() { // call it with each picture; .most is the worst count of flashes in a second
  const N = W * H, hi = new Float32Array(N), lo = new Float32Array(N), dir = new Int8Array(N), turned = new Uint8Array(N), views = [];
  for (let y = 0; y + 75 <= H; y += 37) for (let x = 0; x + 128 <= W; x += 64) views.push({ x, y, turns: [] });
  let t = 0;
  const m = (rgba) => {
    for (let i = 0; i < N; i++) {
      const L = 0.2126 * lin[rgba[i * 4]] + 0.7152 * lin[rgba[i * 4 + 1]] + 0.0722 * lin[rgba[i * 4 + 2]];
      if (!t) { hi[i] = lo[i] = L; continue; }
      hi[i] = Math.max(hi[i], L); lo[i] = Math.min(lo[i], L); turned[i] = 0;
      if (L - lo[i] >= 0.1 && lo[i] < 0.8 && dir[i] !== 1) { dir[i] = turned[i] = 1; hi[i] = L; }
      else if (hi[i] - L >= 0.1 && L < 0.8 && dir[i] !== -1) { dir[i] = -1; turned[i] = 2; lo[i] = L; }
      if (dir[i] === 1) lo[i] = Math.min(L, hi[i]); else if (dir[i] === -1) hi[i] = Math.max(L, lo[i]);
    }
    for (const v of views) {
      const n = [0, 0, 0];
      for (let y = v.y; y < v.y + 75; y++) for (let x = v.x; x < v.x + 128; x++) n[turned[y * W + x]]++;
      for (const k of [1, 2]) if (n[k] >= 2400 && v.turns.at(-1)?.k !== k) v.turns.push({ k, t });
      v.turns = v.turns.filter((e) => e.t > t - 60);
      m.most = Math.max(m.most, v.turns.length / 2);
    }
    t++;
  };
  m.most = 0;
  return m;
}

test('the flash meter counts flashes', () => {
  const dark = new Uint8ClampedArray(W * H * 4), light = dark.map(() => 200), m = meter();
  for (let i = 0; i < 60; i++) m(i % 12 < 6 ? dark : light);
  assert.ok(m.most >= 4 && m.most <= 5, `${m.most}`);
});

test('no fight flashes more than three times in a second', async () => {
  const sim = await newSim();
  let knockouts = 0;
  for (const seed of [0, 2, 6]) {
    let now = 0, q = seed * 77 + 5;
    const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648, chars = [seed % 8, (seed * 5 + 1) % 8], v = new Video(), look = meter();
    const match = new LocalMatch({ sim, chars, seed: BigInt(seed), players: [createBot(3, rnd), createBot(3, rnd)], now: () => now });
    loadPalettes(v);
    const f = new FightView({ match, data, audio: { effect() {} }, options: { flash: true }, mode: 'practice', cards: chars.map((c) => [portrait(c), portrait(c, 'fury')]) });
    f.loadPalette(v);
    for (let t = 0; t < 1900; t++) { now += 1000 / 60; f.update(match.view(now)); f.draw(v); look(v.present()); if (f.koAt === f.t) knockouts++; }
    assert.ok(look.most <= 3, `match ${seed}: ${look.most} flashes in a second`);
  }
  assert.ok(knockouts > 0, 'no knockout was looked at');
});
