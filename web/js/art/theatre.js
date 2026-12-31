// The Rose Theatre, seen from its stage: Lola Sable's public. Chandeliers and footlights are
// palette animation; two spotlights search the house.
import { W, blend } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, nearBy, watchers, wide } from './scene.js';

export function theatre() {
  const s = new Swatch(), R = rng(77);
  const wall = s.ramp(8, '#0c0408', '#1c0810', '#340c18', '#541420', '#781c28', '#a03034', '#c85848'), dark = s.ramp(4, '#080408', '#14080c', '#281014', '#401c1c');
  const gold = s.ramp(8, '#241008', '#4c2410', '#804818', '#b07820', '#d8a838', '#f0d868', '#f8f8c0'), velvet = s.ramp(9, '#180008', '#380410', '#600818', '#900c20', '#c01c2c', '#e04040', '#f87868');
  const cream = s.ramp(4, '#705040', '#b89070', '#e8d0a8', '#f8f8e8'), glass = s.add('#f8f8f8', '#f8e8a0', '#f8d070', '#e8a848'), halo = s.add('#a05028', '#6c3020', '#481c1c');
  const lamp = s.add('#f8f8d8', '#f8d870', '#d88030'), beam = s.add('#985038', '#784030'), rose = s.add('#f85060', '#b01828', '#287038');
  const board = s.ramp(10, '#180808', '#301008', '#4c1c10', '#6c2c14', '#90441c', '#b46428', '#d08838', '#e8b058', '#f8d890'), people = s.add('#100810', '#241018', '#381820', '#583028');

  const house = new Paint(wide(0.3), 176);
  house.gradient(0, 0, house.w, 176, dark, (u, v) => 0.3 + v * 0.3);
  // The ceiling: a painted dome with ribs of gold.
  for (let y = 0; y < 34; y++) for (let x = 0; x < house.w; x++) { const u = (x - house.w / 2) / (house.w * 0.62), v = (34 - y) / 44, a = Math.atan2(v, u) * 7, rib = Math.abs(a - Math.round(a)) < 0.06, d = Math.sqrt(u * u + v * v); house.shade(x, y, rib ? gold : wall, rib ? 0.3 + v * 0.3 : 0.2 + d * 0.3 + (Math.floor(d * 5) % 2) * 0.06); }
  const swag = (x, y, w, h) => { for (let i = 0; i < w; i++) { const k = i / w, drop = Math.sin(k * Math.PI) * h; for (let j = 0; j < drop + 2; j++) house.shade(x + i, y + j, velvet, 0.68 - (Math.abs(Math.sin(j * 0.9 + k * 5)) * 0.3) - Math.abs(k - 0.6) * 0.5); house.set(x + i, y + drop + 2, gold[4]); } };
  for (const [top, deep] of [[34, 44], [78, 42], [120, 40]]) { // three tiers of boxes
    for (let x = -14, n = 0; x < house.w; x += 52, n++) {
      house.poly([[x + 5, top + deep], [x + 5, top + 14], [x + 12, top + 7], [x + 26, top + 4], [x + 40, top + 7], [x + 47, top + 14], [x + 47, top + deep]], (a, b) => house.shade(a, b, dark, 0.05 + (b - top) / 80 + Math.max(0, 0.5 - Math.hypot(a - x - 26, b - top - 20) / 34)));
      for (let k = 0; k < 4; k++) if (R() < 0.86) { const a = x + 11 + k * 9 + R() * 3, b = top + deep - 15 - R() * 3, c = people[Math.floor(R() * 2) + 1]; house.disc(a, b, 3, 3.6, people[3]); house.disc(a - 0.5, b - 1.4, 3, 2.4, people[0]); house.disc(a, b + 10, 5.4, 7, c); if (R() < 0.3) house.rect(a - 2, b + 5, 4, 5, cream[1]); }
      swag(x + 6, top + 6, 20, 9); swag(x + 26, top + 6, 20, 9);
      house.column(x - 4, top + 3, 8, deep - 12, gold); house.rect(x - 6, top + 2, 12, 3, gold[5]); house.rect(x - 6, top + deep - 11, 12, 2, gold[3]);
      const y = top + deep - 14; house.glow(x, top + 16, 15, halo, (c) => c >= dark[0] && c <= dark[3]); house.disc(x, top + 15, 2.6, 3.4, lamp[1]); house.set(x, top + 14, lamp[0]); house.rect(x - 1, top + 19, 2, 3, gold[5]);
      house.gradient(x, y + 4, 52, 13, wall, (u, v) => 0.86 - v * 0.55 - Math.abs(u - 0.5) * 0.3); // the balcony swells towards the stage
      house.rect(x, y + 3, 52, 2, gold[6]); house.rect(x, y + 5, 52, 1, gold[2]); house.rect(x, y + 15, 52, 2, gold[4]); house.rect(x, y + 17, 52, 1, gold[0]);
      house.disc(x + 26, y + 10, 5, 3.6, gold[3]); house.disc(x + 26, y + 9.6, 3.4, 2.2, gold[5]); for (const q of [11, 41]) { house.disc(x + q, y + 10, 4, 2, gold[3]); house.set(x + q, y + 9, gold[6]); } for (const q of [18, 34]) house.rect(x + q - 1, y + 9, 3, 1, gold[4]);
    }
  }

  { // The royal box, two tiers high, in the middle of the house.
    const c = Math.round(house.w / 2), L = c - 54, top = 30;
    house.rect(L - 6, top, 120, 92, wall[1]);
    house.poly([[L + 4, 122], [L + 4, 66], [L + 12, 50], [L + 30, 40], [c, 36], [L + 78, 40], [L + 96, 50], [L + 104, 66], [L + 104, 122]], (a, b) => house.shade(a, b, velvet, 0.12 + Math.abs(Math.sin(a * 0.42)) * 0.16 + Math.max(0, 0.34 - Math.hypot(a - c, (b - 84) * 1.2) / 90)));
    for (const [x, tall, dress] of [[c - 15, 25, 0], [c + 13, 22, 1]]) { // whoever sits there
      const y = 116 - tall; house.disc(x, y + 17, 11, 13, dress ? cream[1] : people[1]); house.disc(x + 1, y + 16, dress ? 7 : 2.6, 11, dress ? cream[2] : cream[2]); house.disc(x, y, 5, 6.4, dress ? board[6] : board[5]); house.disc(x - 1.6, y + 1, 3.2, 5, dress ? board[5] : board[4]); house.disc(x - 1, y - 4, 5.6, 3.6, people[0]); house.rect(x - 6, y - 4, 2.4, 7, people[0]); house.set(x, y, people[0]); house.set(x + 3, y, people[0]); house.rect(x + 0.4, y + 3, 3, 1, dress ? velvet[5] : people[1]); if (dress) { house.disc(x - 1, y - 7, 3.4, 3, people[0]); for (let k = -4; k <= 4; k += 2) house.set(x + k, y - 5 - (k === 0 ? 1 : 0), glass[1]); } else for (let k = 0; k < 4; k++) house.set(x + 5, y + 13 + k * 3, gold[6]);
    }
    for (const d of [-1, 1]) { // curtains held back by cords
      for (let y = 44; y < 122; y++) { const q = (y - 44) / 78, w = q < 0.62 ? 30 - q * 30 : 11 + (q - 0.62) * 22; for (let i = 0; i < w; i++) house.shade(c + d * (51 - i), y, velvet, 0.62 + Math.sin(i * 0.95 + q * 3) * 0.26 - i * 0.008); }
      house.rect(c + d * 46 - 6, 91, 13, 2, gold[6]); house.disc(c + d * 40, 95, 2, 3, gold[5]);
      house.column(c + d * 58 - 5, 38, 10, 84, gold); for (const y of [38, 116]) { house.rect(c + d * 58 - 8, y, 16, 4, gold[5]); house.rect(c + d * 58 - 8, y, 16, 1, gold[7]); } house.disc(c + d * 58, 33, 4, 5, gold[5]);
    }
    for (let i = 0; i < 104; i++) { const k = i / 104, drop = 8 + Math.abs(Math.sin(k * Math.PI * 3)) * 11; for (let j = 0; j < drop; j++) house.shade(c - 52 + i, 38 + j, velvet, 0.8 - Math.abs(Math.sin(j * 0.6 + k * 9)) * 0.36); house.set(c - 52 + i, 38 + drop, gold[6]); house.set(c - 52 + i, 39 + drop, gold[i & 1 ? 3 : 5]); }
    house.gradient(c - 64, 28, 128, 10, gold, (u, v, x) => 0.85 - v * 0.55 - (x % 6 === 0 ? 0.25 : 0)); house.rect(c - 66, 27, 132, 2, gold[7]);
    house.disc(c, 24, 15, 13, gold[2]); house.disc(c, 23, 13, 11, gold[4]); for (let k = 5; k > 0; k--) for (let q = 0; q < 6; q++) house.disc(c + Math.cos(q * 1.05 + k) * k * 1.4, 23 + Math.sin(q * 1.05 + k) * k * 1.2, 2.6, 2.4, velvet[3 + ((k + q) % 5)]); // the rose
    house.gradient(c - 64, 122, 128, 15, wall, (u, v) => 0.95 - v * 0.6 - Math.abs(u - 0.5) * 0.3); house.rect(c - 66, 120, 132, 3, gold[6]); house.rect(c - 66, 120, 132, 1, gold[7]); house.rect(c - 66, 136, 132, 2, gold[4]);
    for (let k = -2; k <= 2; k++) { house.disc(c + k * 24, 129, 8, 4, gold[3]); house.disc(c + k * 24, 128.6, 5, 2.4, gold[6]); }
  }
  // House lights are down. What is left are the lamps on the pillars and the royal box.
  const dim = '#10040c', shining = [...lamp, ...glass, ...halo, ...beam], wicks = [];
  for (const top of [34, 78, 120]) for (let x = -14; x < house.w; x += 52) if (Math.abs(x - house.w / 2) > 60 || top === 120) wicks.push([x, top + 15, 24, 24, 0.55, '#f89838']);
  relight(house, s, { ambient: 0.3, shade: dim, keep: shining, lights: [...wicks, [house.w / 2, 84, 92, 74, 0.85, '#f8b058']] });
  const lustre = new Paint(112, 74); // a chandelier
  { const c = 56; lustre.rect(c - 1, 0, 2, 22, gold[3]); for (let y = 0; y < 22; y += 3) lustre.set(c, y, gold[6]);
    for (const [y, w, n] of [[26, 24, 5], [42, 50, 9]]) {
      for (let x = -w; x <= w; x++) { const d = Math.sqrt(1 - (x / w) ** 2) * 5; lustre.shade(c + x, y + d, gold, 0.85 - Math.abs(x / w - 0.3) * 0.5); lustre.shade(c + x, y + d + 1, gold, 0.5); lustre.shade(c + x, y - d * 0.6, gold, 0.35); }
      for (let k = 0; k < n; k++) { const a = (k / (n - 1)) * 2 - 1, x = c + a * w, d = y + Math.sqrt(1 - a * a) * 5; lustre.rect(x - 1, d - 7, 3, 6, cream[3]); lustre.rect(x, d - 10, 1, 3, lamp[1]); lustre.set(x, d - 9, lamp[0]); for (let j = 0; j < 8 - Math.abs(a) * 3; j++) lustre.set(x, d + 2 + j, glass[(j + k) % 4]); }
      for (let k = 1; k < 8; k++) lustre.line(c, y - 14 + (y > 30 ? 0 : 2), c + ((k - 4) / 4) * w, y, k % 2 ? glass[2] : gold[4]);
    }
    for (let y = 46; y < 68; y++) { const w = 13 * Math.sqrt(1 - ((y - 46) / 22) ** 2); for (let x = -w; x <= w; x++) if ((x + y) & 1 || Math.abs(x) > w - 1.4) lustre.set(c + x, y, glass[(Math.abs(x | 0) + y) % 4]); } lustre.disc(c, 70, 2.4, 3, glass[0]); }

  const drape = new Paint(wide(0.92), 176); // the curtain at both ends, and the valance above
  for (const [x0, x1, dir] of [[-10, 92, 1], [drape.w - 92, drape.w + 10, -1]]) for (let y = 0; y < 176; y++) { // gathered by a cord at two thirds of the height
    const q = y < 112 ? (y / 112) ** 2.2 : 1 - ((y - 112) / 64) ** 0.8 * 0.5, w = (x1 - x0) * (1 - q * 0.5);
    for (let i = 0; i < w; i++) { const x = dir > 0 ? x0 + i : x1 - i, f = i / w; drape.shade(x, y, velvet, 0.44 + Math.sin(f * 30 + Math.sin(y * 0.02) * 1.4) * 0.27 + (f > 0.96 ? -0.3 : 0) - (y > 108 && y < 116 ? 0.15 : 0)); if (i > w - 4 && i < w - 1) drape.set(x, y, gold[y % 3 ? 5 : 3]); }
    if (y > 109 && y < 114) for (let i = 0; i < w + 2; i++) drape.shade(dir > 0 ? x0 + i : x1 - i, y, gold, 0.9 - Math.abs(y - 111) * 0.2 - ((i + y) % 5 === 0 ? 0.3 : 0));
  }
  for (const x of [38, drape.w - 40]) { drape.disc(x, 118, 4, 5, gold[4]); for (let k = -4; k < 5; k++) drape.line(x + k * 0.6, 122, x + k, 138, gold[k & 1 ? 3 : 5]); }
  for (let x = 0; x < drape.w; x++) { const k = (x % 96) / 96, h = 15 + Math.sin(k * Math.PI) * 17; for (let y = 0; y < h; y++) drape.shade(x, y, velvet, 0.62 - Math.abs(Math.sin((y - Math.sin(k * Math.PI) * 15) * 0.42)) * 0.34 - (y < 5 ? 0.2 : 0)); for (let y = 0; y < 5; y++) drape.set(x, h + y, gold[y === 0 ? 6 : (x + (y > 3 ? 1 : 0)) % 2 ? 4 : 2]); }
  for (let x = 0; x < drape.w; x += 96) { drape.gradient(x - 6, 0, 13, 30, velvet, (u) => 0.8 - Math.abs(u - 0.5)); drape.disc(x, 32, 5, 6, gold[5]); drape.disc(x + 1, 31, 2, 3, gold[7]); }

  const rim = new Paint(wide(0.8), 40); // y 142..182: the orchestra rail, and footlights in brass shells
  rim.rect(0, 18, rim.w, 22, wall[2]); rim.gradient(0, 18, rim.w, 20, wall, (u, v, x) => 0.5 - v * 0.35 + (x % 34 === 0 ? -0.3 : x % 34 === 1 ? 0.15 : 0)); rim.rect(0, 15, rim.w, 3, gold[5]); rim.rect(0, 15, rim.w, 1, gold[7]); rim.rect(0, 18, rim.w, 1, gold[1]);
  for (let x = 17; x < rim.w; x += 34) { for (const [r, c] of [[9, gold[2]], [7.6, gold[4]]]) rim.disc(x, 36, r, r * 1.1, c); for (let k = -3; k <= 3; k++) rim.line(x, 38, x + k * 2.6, 29 + Math.abs(k), gold[k & 1 ? 3 : 6]); rim.disc(x, 37, 3.4, 3.4, lamp[1]); rim.disc(x, 37, 1.8, 1.8, lamp[0]); }
  for (const x of [108, 306, 504, 660]) { rim.gradient(x, 3, 20, 13, gold, (u, v) => 0.9 - Math.abs(u - 0.6) - v * 0.2); for (let k = 0; k < 9; k++) { const a = x + 1 + R() * 18, b = -1 + R() * 6; rim.disc(a, b + 2, 3, 3, rose[k % 3 === 2 ? 2 : 1]); if (k % 3 !== 2) { rim.disc(a + 0.6, b + 1.4, 1.6, 1.6, rose[0]); } } }

  relight(drape, s, { ambient: 0.62, shade: dim, keep: shining, more: (x, y) => (y < 40 ? 0.05 : 0.2 - y / 700) });
  relight(rim, s, { ambient: 0.42, shade: dim, keep: shining, lights: Array.from({ length: 24 }, (_, k) => [17 + k * 34, 36, 20, 22, 0.6, '#f8b048']) });

  // Waxed boards, a pool of light in the middle, and what was thrown after the last dance.
  const floor = floorOf((t, x, i) => {
    const w = 34, p = Math.floor(x / w), e = x % w, joint = (i * 2 + p * 23) % 61 === 0, u = (x - 600) / 300, q = (i - 24) / 30, d = Math.sqrt(u * u + q * q);
    const light = Math.max(0, 1 - d) * 0.36 + (d < 0.9 ? 0.07 : 0), shine = Math.max(0, Math.cos((x - 600) / 38)) ** 6 * Math.max(0, 0.16 - i / 200);
    t.shade(x, i, board, (e === 0 || joint ? 0.06 : 0.27 + ((p * 5) % 7) * 0.024 + (e === 1 ? 0.12 : 0) + ((x * 7 + p * 31) % 13 === 0 && (i + x) % 5 < 3 ? -0.05 : 0)) + light + shine + i / 340 - (i < 3 ? 0.14 : 0));
  });
  for (let k = 0; k < 46; k++) { const x = 210 + R() * 780, y = 5 + R() * 44; floor.rect(x, y, 3, 1, rose[1]); floor.rect(x + 1, y - 1, 2, 1, rose[0]); if (k % 9 === 0) { floor.line(x + 3, y, x + 13, y + 2, rose[2]); floor.disc(x, y, 3, 2, rose[1]); floor.disc(x, y - 0.6, 1.8, 1.2, rose[0]); } }
  relight(floor, s, { ambient: 0.34, shade: dim, keep: shining, lights: [[600, 24, 250, 40, 0.95, '#f8d090']] });
  const crowd = [[104, 13, 'a'], [130, 12, 'b'], [196, 14, 'a'], [226, 10, 'b'], [290, 4, 'a'], [352, 0, 'b'], [452, 6, 'a'], [556, 13, 'b'], [584, 12, 'a'], [620, 14, 'b']];

  // Between the camera and the fight: footlights, and what was thrown on the stage.
  const shell = (p, x) => { p.disc(x + 11, 21, 11, 12, (a, b, u, q) => p.shade(a, b, gold, 0.5 - q * 0.45 - (Math.abs(Math.sin(u * 9)) < 0.3 ? 0.3 : 0))); p.rect(x + 3, 9, 17, 1, lamp[1]); p.rect(x + 6, 8, 11, 1, lamp[0]); };
  const roses = (p, x) => { for (const [a, b, d] of [[0, 15, 20], [8, 18, 22], [30, 14, -20]]) { p.line(x + a + 3, b + 2, x + a + d, b + 4, rose[2]); p.disc(x + a + 2, b + 1, 4, 3.4, (i, j, u, q) => p.set(i, j, rose[u * u + q * q < 0.3 || u + q < -0.4 ? 0 : 1])); } };
  const gear = nearBy([[36, shell], [130, shell], [224, shell], [280, roses], [318, shell], [412, shell], [506, shell], [600, shell], [650, roses], [694, shell], [788, shell], [882, shell]]);
  return {
    name: 'ROSE THEATRE', wind: 0.04, colors: s.colors, lamps: [...lamp, ...glass], crowdPalette: CROWD_PALETTES[3],
    hours: [
      { all: [0.6, 0.72, 1.24, 0.3], parts: [[beam, [0.7, 1, 1.7, 0.4]], [velvet, [0.5, 0.6, 1.3, 0.35]]] }, // second act: blue light
      { all: [1.28, 0.86, 0.68, 0.05], parts: [[beam, [1.3, 1.2, 0.7]], [velvet, [1.25, 0.8, 0.8]]] }, // the finale
    ],
    animate(pal, t) {
      glass.forEach((c, i) => { pal[c] = s.colors[glass[(i + (t >> 3)) & 3] - STAGE_BASE]; });
      const k = [0, 0.08, 0.03, 0.12, 0.05, 0, 0.1, 0.02][(t >> 3) & 7];
      for (const c of halo) pal[c] = blend(s.colors[c - STAGE_BASE], '#200c10', k);
    },
    draw(v, cam, t, excited) {
      v.layer(house, cam * 0.3, 0);
      for (const [x, sp, ph] of [[60, 0.011, 0], [324, 0.009, 2]]) { // spotlights
        const tip = x + Math.sin(t * sp + ph) * 90;
        for (let y = 18; y < 168; y++) { const k = (y - 18) / 150, m = x + (tip - x) * k, w = 2 + k * 17, c = beam[k > 0.55 ? 1 : 0]; for (let i = Math.ceil(m - w); i < m + w; i++) if (((i + y) & 1) && i >= 0 && i < W && (y & 3 || k < 0.5)) v.px[y * W + i] = c; }
      }
      for (const x of [10, 462]) v.layer(lustre, cam * 0.45 - x, 12);
      watchers(v, crowd, cam, t, excited);
      v.layer(rim, cam * 0.8, 142);
      v.layer(drape, cam * 0.92, 0);
      drawFloor(v, cam, floor.px);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 12, colors: [rose[0], rose[1], velvet[6]], vx: 0.1, vy: 0.42, size: 3, sway: 16 }); // petals
    },
  };
}
