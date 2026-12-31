// Saint Grave's, the hospital above the town, closed for nineteen years. The power is still on. In the
// tanks grow black roses, and somebody has been watering them.
import { W, blend } from '../gfx.js';
import { text } from '../font.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, nearBy, watchers, wide } from './scene.js';

const TANKS = [186, 238, 408, 460], WINDOWS = [92, 566], DOOR = 336;

export function ward() {
  const s = new Swatch(), R = rng(77);
  const night = s.ramp(6, '#040810', '#0c1828', '#183048', '#305470', '#688ca0'), moon = s.add('#e8f0e8', '#b0c4c4');
  const plaster = s.ramp(7, '#080c0c', '#141c1a', '#243028', '#3a4838', '#586450', '#80886c'), tile = s.ramp(7, '#081010', '#142422', '#26403a', '#406258', '#6c8c7c', '#a8c0ac');
  const steel = s.ramp(7, '#080c10', '#1c2428', '#38444a', '#5c6c70', '#90a0a0', '#d0dcd8'), linen = s.ramp(5, '#242c30', '#4c585a', '#889490', '#c0c8bc', '#ecece0');
  const broth = s.ramp(6, '#042018', '#0c4c34', '#188454', '#40c078', '#98f0a8'), bloom = s.ramp(4, '#040408', '#140c18', '#301828', '#5c2440'), bubble = s.add('#d8f8d0', '#70d898');
  const wood = s.ramp(5, '#0c0808', '#201612', '#3c2a20', '#5c4432', '#84684c'), red = s.ramp(4, '#200408', '#580c14', '#a01c24', '#e84c40'), bulb = s.add('#f8f8e8', '#d8f0e0'), sign = s.add('#f8b0a0', '#e03028', '#701018');
  const slab = s.ramp(9, '#060a0a', '#101a1a', '#1e2c2a', '#30443e', '#486058', '#6a8478', '#94ac9c', '#c4d4c4');
  s.air = [...night, ...moon];

  const wall = new Paint(wide(0.55), 180), nick = Array.from({ length: 60 }, () => [R() * wall.w, 8 + R() * 78, 5 + R() * 18, 3 + R() * 10]);
  for (let y = 0; y < 180; y++) for (let x = 0; x < wall.w; x++) {
    if (y < 92) wall.shade(x, y, plaster, 0.46 - y / 420 + Math.sin(x * 0.05 + y * 0.03) * 0.03 + ((x * 13 + y * 7) % 31 === 0 ? 0.06 : 0) - (Math.abs(Math.sin(x * 0.071) + Math.sin(x * 0.19)) > 1.62 ? Math.max(0, 0.16 - y / 600) : 0)); // water has run down here for years
    else { const r = Math.floor((y - 96) / 7), c = Math.floor((x + (r % 2) * 5) / 10), joint = (y - 96) % 7 === 6 || (x + (r % 2) * 5) % 10 === 9, gone = (c * 17 + r * 29) % 43 === 0; if (gone) wall.shade(x, y, plaster, 0.25); else wall.shade(x, y, tile, joint ? 0.16 : 0.52 + ((c * 7 + r * 5) % 5) * 0.03 - (y - 92) / 300 + ((y - 96) % 7 === 0 ? 0.1 : 0)); }
  }
  for (const [x, y, a, b] of nick) wall.disc(x, y, a, b, (i, j, u, v) => { if (u * u + v * v + Math.sin(i * 0.9 + j) * 0.2 < 0.7) wall.shade(i, j, tile, 0.2 + ((i * 3 + j * 5) % 7) * 0.02); }); // the paint has come away
  wall.rect(0, 90, wall.w, 5, steel[2]); wall.rect(0, 90, wall.w, 1, steel[4]); wall.rect(0, 95, wall.w, 1, plaster[0]);
  for (const cx of WINDOWS) { // tall windows, and what is left of the curtains
    const inside = (x, y, m) => (y >= 40 ? Math.abs(x - cx) < 34 + m && y < 128 + m : (x - cx) ** 2 + (y - 40) ** 2 < (34 + m) ** 2);
    for (let y = 0; y < 136; y++) for (let x = cx - 44; x < cx + 44; x++) if (inside(x, y, 0)) wall.shade(x, y, night, 0.72 - (y - 8) / 190); else if (inside(x, y, 5)) wall.shade(x, y, plaster, 0.75 - (x - cx) / 160);
    if (cx < 300) wall.disc(cx + 10, 40, 14, 14, (x, y, u, v) => wall.set(x, y, moon[u * 0.5 + v > 0.5 ? 1 : 0]));
    for (let k = 0; k < 3; k++) { const x0 = cx - 22 + k * 22, tree = (x, y, a, n) => { if (!n) return; const x1 = x + Math.cos(a) * n * 3.4, y1 = y - Math.sin(a) * n * 3.4; wall.line(x, y, x1, y1, night[0]); if (n > 3) wall.line(x + 1, y, x1 + 1, y1, night[0]); tree(x1, y1, a + 0.5 + (k % 2) * 0.12, n - 1); tree(x1, y1, a - 0.42, n - 1); }; tree(x0, 126, 1.5 + k * 0.08, 6); }
    for (let y = 0; y < 136; y++) for (let x = cx - 44; x < cx + 44; x++) if (!inside(x, y, 0) && inside(x, y, 5)) wall.shade(x, y, plaster, 0.75 - (x - cx) / 160);
    for (const x of [cx - 12, cx + 11]) for (let y = 8; y < 128; y++) if (inside(x, y, 0)) { wall.set(x, y, steel[1]); wall.set(x + 1, y, steel[0]); }
    for (const y of [40, 70, 100]) for (let x = cx - 34; x < cx + 34; x++) if (inside(x, y, 0)) { wall.set(x, y, steel[1]); wall.set(x, y + 1, steel[0]); }
    wall.rect(cx - 46, 2, 92, 2, steel[3]);
    for (const d of [-1, 1]) for (let i = 0; i < 24; i++) { const end = 122 + Math.sin(i * 1.7 + cx) * 10 - (i > 15 ? (i - 15) * 7 : 0); for (let y = 4; y < end; y++) wall.shade(cx + d * (46 - i), y, linen, 0.45 + Math.sin(i * 1.1 + y * 0.015) * 0.24 - y / 420); }
    wall.box(cx - 42, 128, 84, 6, [plaster[1], plaster[4], plaster[6]]);
  }
  { // the way to the theatre: double doors, and a light behind them
    const x = DOOR; wall.rect(x - 36, 56, 72, 124, steel[1]); wall.rect(x - 34, 58, 68, 122, steel[0]);
    for (const d of [0, 1]) { const a = x - 32 + d * 33; wall.gradient(a, 60, 31, 120, steel, (u, v) => 0.56 - v * 0.2 - Math.abs(u - (d ? 0.3 : 0.7)) * 0.15); wall.rect(a, 140, 31, 12, steel[2]); wall.disc(a + 15, 84, 9, 9, steel[1]); wall.disc(a + 15, 84, 7.4, 7.4, (i, j, u, v) => wall.set(i, j, sign[v < 0.1 - u * 0.3 ? 1 : 2])); wall.line(a + 11, 88, a + 18, 78, sign[0]); wall.rect(a + (d ? 2 : 27), 108, 2, 16, steel[5]); wall.rect(a + 5, 112, 21, 1, steel[2]); }
    wall.rect(x - 32 + 5, 128, 1, 9, red[1]); // a line somebody drew
    wall.rect(x - 38, 38, 76, 15, steel[0]); wall.rect(x - 37, 39, 74, 13, red[0]); text(wall, 'SURGERY', x - 27, 42, sign[1]);
  }
  text(wall, 'WARD 7', 24, 78, plaster[1]); text(wall, 'WARD 7', 23, 77, tile[5]); text(wall, 'BE QUIET', 498 - 210, 26, plaster[2]);
  for (const x of [148, 500]) { wall.rect(x, 104, 24, 30, steel[1]); wall.box(x + 1, 105, 22, 28, [steel[2], steel[4], steel[5]]); wall.rect(x + 10, 110, 4, 12, red[2]); wall.rect(x + 6, 114, 12, 4, red[2]); } // first aid, and none left
  for (const y of [14, 20]) for (let x = 0; x < wall.w; x++) if (!WINDOWS.some((c) => Math.abs(x - c) < 46)) { wall.set(x, y, steel[4]); wall.set(x, y + 1, steel[3]); wall.set(x, y + 2, steel[1]); if (x % 64 < 3) wall.rect(x, y - 1, 1, 5, steel[2]); }

  // The tanks: thick glass, green light, and the roses.
  const tanks = new Paint(wide(0.55), 180);
  for (const [n, x] of TANKS.entries()) {
    tanks.rect(x + 3, 0, 5, 40, steel[1]); tanks.rect(x + 4, 0, 1, 40, steel[4]); tanks.rect(x + 32, 0, 4, 40, steel[1]); tanks.rect(x + 33, 0, 1, 40, steel[3]);
    for (let y = 46; y < 146; y++) for (let i = 1; i < 39; i++) { const u = i / 40; tanks.shade(x + i, y, broth, 0.28 + (1 - Math.abs(u - 0.5) * 1.9) * 0.42 + (y - 46) / 420 + (y < 52 ? 0.35 : 0)); }
    const stem = (y) => x + 20 + Math.sin(y * 0.07 + n * 1.9) * 5; for (let y = 92 - n % 2 * 10; y < 146; y++) { tanks.rect(stem(y) - 1, y, 3, 1, bloom[1]); if (y % 11 === n) { const d = (y >> 2) % 2 ? 1 : -1; tanks.poly([[stem(y), y], [stem(y) + d * 9, y - 6], [stem(y) + d * 13, y - 1], [stem(y) + d * 5, y + 3]], bloom[1]); tanks.line(stem(y), y, stem(y) + d * 11, y - 2, bloom[2]); } }
    const hx = stem(80) - 0.5, hy = 80 - (n % 2) * 10; // the flower, larger than a flower ought to be
    for (const [a, b, r] of [[-7, 2, 8], [7, 3, 8], [0, 7, 8], [-5, -5, 8], [6, -5, 8]]) { tanks.disc(hx + a, hy + b, r, r * 0.9, bloom[0]); tanks.disc(hx + a, hy + b, r - 1, r * 0.9 - 1, (i, j, u, v) => tanks.shade(i, j, bloom, 0.55 - u * 0.2 - v * 0.42)); }
    for (let q = 0; q < 60; q++) { const a = q * 0.24, r = 8.4 - q * 0.13; tanks.set(hx + Math.cos(a) * r, hy + Math.sin(a) * r * 0.85, bloom[q % 9 < 5 ? 0 : 3]); }
    for (let y = 48; y < 144; y++) { tanks.set(x + 4, y, broth[4]); if (y < 116) tanks.set(x + 6, y, broth[5]); tanks.set(x + 36, y, broth[1]); tanks.set(x, y, steel[1]); tanks.set(x + 39, y, steel[0]); }
    for (const [y, h] of [[36, 11], [144, 14]]) { tanks.gradient(x - 3, y, 46, h, steel, (u) => 0.86 - Math.abs(u - 0.32) * 1.2); tanks.rect(x - 3, y, 46, 1, steel[6]); tanks.rect(x - 3, y + h - 1, 46, 1, steel[0]); for (let k = 2; k < 44; k += 8) tanks.rect(x + k, y + 4, 2, 2, steel[1]); }
    tanks.gradient(x + 1, 158, 38, 22, steel, (u) => 0.5 - Math.abs(u - 0.32) * 0.7); tanks.rect(x + 26, 148, 9, 5, steel[0]); tanks.rect(x + 28, 149, 5, 3, n === 2 ? red[2] : broth[4]);
    text(tanks, String(n + 1), x + 8, 147, steel[1]);
  }

  // What stands about on the ward hides the feet of those who watch.
  const front = new Paint(wide(0.8), 84); // y 100..184
  const bed = (x) => { // iron bedsteads, the sheets still on them
    for (const [a, h] of [[0, 46], [92, 36]]) { front.column(x + a, 78 - h, 4, h + 4, steel); front.column(x + a + 8, 80 - h, 2, h - 6, steel); front.rect(x + a, 78 - h, 12, 3, steel[5]); front.rect(x + a, 80 - h + 14, 12, 2, steel[3]); }
    front.poly([[x + 8, 50], [x + 24, 46], [x + 94, 50], [x + 94, 60], [x + 8, 62]], (i, j) => front.shade(i, j, linen, 0.82 - (j - 46) / 26 - Math.max(0, Math.sin(i * 0.33 + j * 0.4)) * 0.12)); front.poly([[x + 8, 48], [x + 13, 40], [x + 30, 41], [x + 33, 49], [x + 20, 53]], (i, j) => front.shade(i, j, linen, 1 - (j - 40) / 20));
    front.poly([[x + 44, 56], [x + 90, 56], [x + 86, 76], [x + 78, 68], [x + 68, 78], [x + 58, 70], [x + 48, 76]], (i, j) => front.shade(i, j, linen, 0.6 - (j - 56) / 40 - Math.max(0, Math.sin(i * 0.5)) * 0.2)); for (const a of [4, 94]) front.disc(x + a, 81, 3, 3, steel[1]);
  };
  const drip = (x) => { front.column(x, 6, 2, 74, steel); front.rect(x - 7, 6, 16, 2, steel[4]); front.poly([[x - 9, 9], [x - 2, 9], [x - 2, 23], [x - 5, 27], [x - 9, 23]], broth[3]); front.rect(x - 8, 10, 2, 11, broth[5]); front.line(x - 5, 27, x - 10, 62, steel[5]); front.rect(x - 8, 79, 18, 2, steel[3]); };
  const trolley = (x) => { for (const y of [48, 68]) { front.rect(x, y, 56, 3, steel[4]); front.rect(x, y, 56, 1, steel[6]); } for (const a of [1, 53]) front.column(x + a, 44, 2, 38, steel); for (let i = 0; i < 6; i++) { const h = 6 + ((i * 7) % 5); front.rect(x + 6 + i * 8, 48 - h, 5, h, i % 3 ? steel[3] : broth[3]); front.rect(x + 6 + i * 8, 48 - h, 1, h, i % 3 ? steel[5] : broth[5]); front.rect(x + 7 + i * 8, 46 - h, 3, 2, wood[3]); } front.rect(x + 8, 62, 22, 6, linen[2]); front.rect(x + 8, 62, 22, 1, linen[4]); for (const a of [2, 54]) front.disc(x + a, 82, 2, 2, steel[0]); };
  const chair = (x) => { // nobody has sat in it since. it has moved, though
    for (const [cx, r] of [[x + 14, 17], [x + 34, 7]]) { const cy = 82 - r; for (let k = 0; k < 200; k++) { const a = (k / 200) * 6.283; front.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, steel[a > 3.4 && a < 5.6 ? 5 : 3]); front.set(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), steel[1]); } for (let k = 0; k < 6; k++) { const a = k * 0.524 + 0.2; front.line(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, steel[2]); } }
    front.poly([[x + 2, 22], [x + 7, 22], [x + 12, 56], [x + 7, 56]], (i, j) => front.shade(i, j, wood, 0.8 - (j - 22) / 60)); front.rect(x + 8, 54, 26, 5, wood[3]); front.rect(x + 8, 54, 26, 1, wood[4]); front.line(x - 5, 20, x + 4, 22, steel[5]); front.line(x + 9, 43, x + 32, 43, steel[5]); front.line(x + 32, 43, x + 33, 56, steel[4]); front.line(x + 33, 58, x + 42, 78, steel[4]); front.rect(x + 38, 77, 9, 2, steel[3]);
  };
  bed(14); drip(126); trolley(206); chair(322); bed(430); drip(544); trolley(612); bed(686);

  const dark = '#04100e', shine = [...bulb, ...sign, ...bubble, ...broth.slice(3)];
  const green = TANKS.map((x) => [x + 20, 96, 74, 86, 0.52, '#40e088']);
  relight(wall, s, { ambient: 0.26, shade: dark, keep: [...shine, ...night, ...moon], lights: [...green, ...WINDOWS.map((x) => [x, 60, 78, 96, 0.55, '#5c98c0']), [DOOR, 72, 60, 54, 0.6, '#e83828']] });
  relight(tanks, s, { ambient: 0.62, shade: dark, keep: [...shine, ...broth, ...bloom] });
  relight(front, s, { ambient: 0.36, shade: dark, keep: shine, lights: [...TANKS.map((x) => [x * 1.24 + 14, 26, 90, 80, 0.5, '#40e088']), [110, 14, 100, 80, 0.4, '#5c98c0'], [710, 14, 100, 80, 0.4, '#5c98c0']] });

  // The lamp over an operating table that is no longer there.
  const lamp = new Paint(90, 60);
  lamp.column(43, 0, 4, 26, steel); lamp.gradient(8, 26, 74, 9, steel, (u, v) => 0.95 - Math.abs(u - 0.35) * 0.9 - v * 0.5); lamp.disc(45, 35, 41, 9, (x, y, u, v) => lamp.shade(x, y, steel, 0.6 - v * 0.4 - u * 0.25)); lamp.disc(45, 38, 36, 6.4, steel[1]);
  for (const [a, b] of [[-26, 0], [-13, 3], [0, -2], [13, 3], [26, 0], [0, 4]]) { lamp.disc(45 + a, 38 + b, 6, 2.4, bulb[1]); lamp.disc(45 + a, 38 + b, 4.4, 1.6, bulb[0]); }
  relight(lamp, s, { ambient: 0.8, shade: dark, keep: shine });
  const hung = new Paint(90, 78); for (let y = 0; y < 78; y++) for (let x = 0; x < 90; x++) hung.set(x, y, lamp.get(x, y < 20 ? y : y - 18)); // low, under the names of the fighters

  // Tiles in two colours. The tanks and the lamp lie on them, for the floor is wet.
  const rows = [0, 4, 9, 16, 25, 37, 60], glare = [[600, 330, 0.6, '#d8f8e8'], [345, 90, 0.5, '#40e088'], [452, 60, 0.4, '#40e088'], [790, 90, 0.5, '#40e088'], [130, 120, 0.4, '#5c98c0'], [1060, 120, 0.4, '#5c98c0']];
  const floor = floorOf((t, x, i) => {
    const r = rows.findIndex((q, k) => i >= q && i < rows[k + 1]), c = Math.floor((x + (r % 2) * 20) / 40), e = (x + (r % 2) * 20) % 40, odd = (c + r) % 2, crack = Math.abs(Math.sin(c * 7.1 + r * 3.3)) > 0.93 && Math.abs(e - 20 - (i - rows[r]) * (c % 2 ? 1.6 : -1.4)) < 1;
    t.shade(x, i, slab, e === 0 || i === rows[r] || crack ? 0.07 : (odd ? 0.32 : 0.6) + i / 380 + (e === 1 || i === rows[r] + 1 ? 0.1 : 0) + ((x * 13 + i * 7) % 29 === 0 ? -0.08 : 0) - (i < 3 ? 0.2 : 0));
  });
  relight(floor, s, { ambient: 0.36, shade: dark, keep: shine, lights: glare.map(([x, w, k, c]) => [x, c === '#d8f8e8' ? 24 : 4, w * 0.8, c === '#d8f8e8' ? 34 : 44, k, c]) });

  const crowd = [[70, 10, 'a'], [158, 14, 'b'], [262, 12, 'a'], [302, 13, 'b'], [382, 10, 'a'], [520, 15, 'b'], [588, 12, 'a'], [664, 13, 'b']];
  const tray = (p, x) => { p.gradient(x, 15, 52, 6, steel, (u, q) => 0.9 - q * 0.5 - Math.abs(u - 0.3) * 0.4); p.rect(x, 15, 52, 1, steel[6]); for (const [a, h] of [[8, 7], [18, 5], [27, 8], [38, 6]]) { p.line(x + a, 15, x + a + 3, 15 - h, steel[5]); p.line(x + a + 1, 15, x + a + 4, 15 - h, steel[3]); } };
  const jar = (p, x) => { p.gradient(x, 3, 20, 18, broth, (u) => 0.85 - Math.abs(u - 0.35) * 0.9); p.disc(x + 10, 11, 5, 5, bloom[1]); p.disc(x + 9, 10, 2.4, 2, bloom[3]); p.line(x + 10, 15, x + 11, 20, bloom[1]); p.rect(x - 1, 1, 22, 3, steel[4]); p.rect(x - 1, 20, 22, 2, steel[2]); p.rect(x + 3, 5, 1, 13, bubble[0]); };
  const files = (p, x) => { for (const [a, b, d] of [[0, 16, 3], [10, 13, -2], [26, 17, 2]]) p.poly([[x + a, b], [x + a + 24, b + d], [x + a + 22, b + d + 5], [x + a - 2, b + 5]], (i, j) => p.shade(i, j, linen, 0.8 - (j - b) / 14)); };
  const gear = nearBy([[60, files], [230, jar], [262, jar], [420, tray], [590, files], [760, jar], [890, tray]]);
  return {
    name: "SAINT GRAVE'S", wind: 0.06, colors: s.colors, lamps: [...broth, ...bubble, ...bulb, ...sign], crowdPalette: CROWD_PALETTES[4],
    hours: [
      { all: [0.6, 0.66, 0.78, 0.1], set: [[night, '#04060c', '#081020', '#101c34', '#1c3048', '#385468'], [moon, '#90a8b0', '#607880']] }, // the lights are going
      { all: [1.16, 0.8, 0.74, 0.08], set: [[night, '#100406', '#2c0c10', '#601818', '#a83c28', '#e08048'], [moon, '#f8b880', '#d87850']] }, // a red morning, and it helps nobody
    ],
    animate(pal, t) {
      const k = Math.sin(t * 0.035) * 0.5 + 0.5, n = t % 421, low = n < 6 || (n > 13 && n < 17) ? 0.45 : 0;
      for (const c of broth.slice(2)) pal[c] = blend(s.colors[c - STAGE_BASE], '#083828', k * 0.22);
      for (const c of bulb) pal[c] = blend(s.colors[c - STAGE_BASE], '#304840', low);
      for (const c of sign) pal[c] = blend(s.colors[c - STAGE_BASE], '#200408', (t >> 6) % 7 === 3 ? 0.35 : 0);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.55;
      v.layer(wall, wx, 0);
      v.layer(tanks, wx, 0);
      for (const [n, x] of TANKS.entries()) for (let i = 0; i < 7; i++) { // they breathe
        const a = (t * (0.35 + (i % 3) * 0.12) + i * 31 + n * 17) % 90, px = x + 9 + ((i * 11 + n * 5) % 24) + Math.sin(a * 0.15 + i) * 2 - wx, y = 141 - a;
        v.plot(Math.round(px), Math.round(y), bubble[i % 2]); if (i % 3 === 0) v.plot(Math.round(px) + 1, Math.round(y), bubble[1]);
      }
      watchers(v, crowd, cam, t, excited, 180);
      v.layer(front, cam * 0.8, 100);
      v.layer(hung, -(260 - cam * 0.7 + Math.round(Math.sin(t * 0.018) * 4)), -8);
      drawFloor(v, cam, floor.px);
      for (let i = 0; i < 5; i++) { const a = ((i * 97 + t * 0.22 - cam) % (W + 160) + W + 160) % (W + 160) - 80; v.mesh(a, 178 + (i % 3) * 7, 46, 4, slab[3]); } // cold air along the floor
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 9, colors: [linen[3], broth[4], linen[2]], vx: 0.08, vy: 0.16, size: 1, sway: 8 });
    },
  };
}
