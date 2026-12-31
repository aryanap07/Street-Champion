// The Midnight House, where Noor Vesper receives: a dining room behind the face of the tower clock,
// seen from the wrong side. The table is laid for everybody. One chair is empty, and stays so.
import { blend } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, nearBy, watchers, wide } from './scene.js';

const TURN = Math.PI * 2, CX = 283, CY = 84, RAD = 72; // the clock on the wall layer
export function midnight() {
  const s = new Swatch(), R = rng(120);
  const sky = s.ramp(9, '#080820', '#101038', '#202060', '#383888', '#5858a8', '#8880c0'), moon = s.ramp(4, '#a8a8d0', '#d0d0e8', '#f0f0f8', '#f8f8f8'), town = s.ramp(3, '#0c0c28', '#181840', '#282860'), pane = s.add('#f8d878', '#c89048');
  const panel = s.ramp(8, '#08040c', '#140a1c', '#24122c', '#3a1c44', '#54305c', '#785080', '#a880a0'), marble = s.ramp(6, '#06060c', '#10101c', '#20202e', '#383848', '#606078');
  const gold = s.ramp(7, '#241008', '#543014', '#8c5c20', '#c89030', '#e8c058', '#f8f0b0'), velvet = s.ramp(6, '#0c0418', '#200c38', '#381860', '#582c90', '#8450c0'), iron = s.ramp(3, '#06060e', '#14142a', '#2c2c50');
  const linen = s.ramp(5, '#403858', '#787098', '#b0a8c8', '#e0d8e8', '#f8f8f8'), wax = s.add('#201828', '#40304c'), flame = s.add('#f8f8c8', '#f8d050', '#f09020', '#c04810'), halo = s.add('#a06038', '#6c3c34', '#442434');
  const tile = s.ramp(9, '#06060c', '#101020', '#202038', '#383858', '#606088', '#9090b0', '#c8c8d8', '#f0f0f8'), seal = s.add('#d03048', '#801830');
  s.air = [...sky, ...moon, ...town];

  const back = new Paint(wide(0.1), 176);
  back.gradient(0, 0, back.w, 176, sky, (u, v) => 0.1 + v * 0.75);
  for (let i = 0; i < 150; i++) back.set(R() * back.w, R() * 110, i % 5 ? sky[7] : moon[2]);
  back.glow(236, 60, 66, [sky[7], sky[6], sky[5]]);
  back.disc(236, 60, 37, 37, (x, y, u, v) => back.shade(x, y, moon, 0.98 - Math.max(0, u * 0.55 + v * 0.5) * 0.9)); // a full moon and its seas
  for (const [x, y, a, b] of [[222, 50, 10, 7], [234, 64, 13, 8], [250, 46, 6, 5], [224, 78, 7, 4], [254, 72, 5, 5], [242, 38, 5, 3]]) back.disc(x, y, a, b, (i, j, u, v) => { if ((i - 236) ** 2 + (j - 60) ** 2 < 1260 && u * u + v * v < 0.9) back.shade(i, j, moon, 0.35 + (u * u + v * v) * 0.3); });
  for (const [x, y, w, h] of [[170, 88, 120, 6], [262, 80, 70, 5], [60, 60, 100, 5], [340, 100, 110, 6]]) for (let j = 0; j < h; j++) { const q = w * Math.sqrt(1 - ((j - h * 0.6) / h) ** 2) * 0.5; for (let i = -q; i < q; i++) back.set(x + i + j * 3, y + j, j < 2 ? sky[7] : sky[4]); }
  for (let x = 0; x < back.w;) { const w = 9 + R() * 16, h = 16 + R() * 26, y = 158 - h, c = town[R() < 0.5 ? 1 : 2]; back.rect(x, y, w, h + 20, c); back.poly([[x - 1, y], [x + w / 2, y - 5 - R() * 8], [x + w + 1, y]], town[0]); for (let k = 0; k < 3; k++) if (R() < 0.45) back.rect(x + 2 + R() * (w - 5), y + 4 + k * 7, 2, 3, pane[k & 1]); x += w; }

  // The wall: panels, two windows, and in the middle the clock.
  const wall = new Paint(wide(0.4), 176), windows = [84, 484], inWindow = (x, y, m = 0) => windows.some((c) => Math.abs(x - c) < 25 + m && y < 134 + m && y > 46 - Math.sqrt(Math.max(0, (50 + m) ** 2 - (Math.abs(x - c) + 25) ** 2)) - m * 0.2);
  for (let y = 0; y < 176; y++) for (let x = 0; x < wall.w; x++) {
    const px = (x + 12) % 38, py = (y + 6) % 62, edge = px < 2 || py < 2, inner = px === 5 || py === 5, lit = px === 33 || py === 57;
    wall.shade(x, y, panel, 0.42 - Math.abs(y - 90) / 500 + (edge ? -0.26 : inner ? -0.14 : lit ? 0.16 : 0) + ((x * 7 + (y >> 3) * 3) % 23 === 0 ? -0.05 : 0));
  }
  for (let y = 0; y < 142; y++) for (let x = 0; x < wall.w; x++) if (inWindow(x, y, 6)) wall.shade(x, y, marble, 0.65 + ((x + y) % 11 === 0 ? 0.2 : 0)); 
  for (let y = 0; y < 142; y++) for (let x = 0; x < wall.w; x++) if (inWindow(x, y)) wall.set(x, y, 0);
  for (const c of windows) {
    for (const q of [-9, 8]) for (let y = 0; y < 134; y++) if (inWindow(c + q, y)) wall.rect(c + q, y, 2, 1, iron[1]);
    for (const y of [52, 80, 108]) wall.rect(c - 25, y, 50, 2, iron[1]);
    for (let a = 0; a < 40; a++) { const u = c + Math.cos((a / 40) * TURN) * 9, v = 32 + Math.sin((a / 40) * TURN) * 9; wall.rect(u, v, 2, 2, iron[1]); }
    for (const d of [-1, 1]) for (let y = 12; y < 158; y++) { const q = y / 158, w = q < 0.62 ? 19 - q * 14 : 8 + (q - 0.62) * 34; for (let i = 0; i < w; i++) wall.shade(c + d * (38 - i), y, velvet, 0.62 + Math.sin(i * 1.1 + q * 4) * 0.3 - i * 0.01); if (y > 96 && y < 100) wall.rect(c + d * 38 - (d > 0 ? w : 0), y, w, 1, gold[4]); }
    for (let i = 0; i < 84; i++) { const k = i / 84, drop = 7 + Math.abs(Math.sin(k * Math.PI * 2)) * 11; for (let j = 0; j < drop; j++) wall.shade(c - 42 + i, 8 + j, velvet, 0.8 - Math.abs(Math.sin(j * 0.6 + k * 8)) * 0.4); wall.set(c - 42 + i, 8 + drop, gold[5]); wall.set(c - 42 + i, 9 + drop, gold[i & 1 ? 2 : 4]); }
    wall.gradient(c - 45, 5, 90, 5, gold, (u, v) => 0.8 - v * 0.5);
  }
  // The clock: a stone ring, a ring of numerals back to front, and clear glass for the moon.
  const ring = (r0, r1, f) => wall.disc(CX, CY, r1, r1, (x, y) => { const d = Math.hypot(x + 0.5 - CX, y + 0.5 - CY); if (d >= r0) f(x, y, (d - r0) / (r1 - r0), Math.atan2(y - CY, x - CX)); });
  ring(0, RAD + 14, (x, y, k, a) => wall.shade(x, y, marble, 0.55 + (Math.abs(((a / TURN) * 24 + 24) % 1) < 0.06 ? -0.4 : 0) - Math.sin(a) * 0.2)); 
  ring(RAD, RAD + 4, (x, y, k, a) => wall.shade(x, y, gold, 0.75 - Math.sin(a + 0.7) * 0.35));
  ring(0, RAD, (x, y) => wall.set(x, y, 0));
  ring(RAD - 19, RAD - 17.6, (x, y) => wall.set(x, y, iron[1])); ring(RAD - 3, RAD, (x, y, k, a) => wall.set(x, y, Math.abs(((a / TURN) * 60 + 60.5) % 1 - 0.5) < 0.2 ? gold[4] : iron[1])); ring(17, 18.4, (x, y) => wall.set(x, y, iron[1]));
  const thick = (x0, y0, x1, y1, w, c) => { const n = Math.hypot(x1 - x0, y1 - y0), u = -(y1 - y0) / n * w, v = (x1 - x0) / n * w; wall.poly([[x0 + u, y0 + v], [x1 + u, y1 + v], [x1 - u, y1 - v], [x0 - u, y0 - v]], c); };
  const NUM = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  NUM.forEach((n, h) => { // from inside, the hours run the other way
    const a = -Math.PI / 2 - (h / 12) * TURN, ax = Math.cos(a), ay = Math.sin(a), at = (r, q) => [CX + ax * r + ay * q, CY + ay * r - ax * q], w = [...n].reduce((k, c) => k + (c === 'I' ? 2.6 : 5.4), 0);
    let q = -w / 2;
    for (const c of n) { const cw = c === 'I' ? 2.6 : 5.4, l = (a0, b0, a1, b1, t) => thick(...at(a0, q + b0), ...at(a1, q + b1), t, iron[0]); if (c === 'I') l(RAD - 16, cw / 2, RAD - 4, cw / 2, 0.8); else if (c === 'V') { l(RAD - 16, cw / 2, RAD - 4, 0.6, 0.9); l(RAD - 16, cw / 2, RAD - 4, cw - 0.6, 0.6); } else { l(RAD - 16, 0.6, RAD - 4, cw - 0.6, 0.9); l(RAD - 16, cw - 0.6, RAD - 4, 0.6, 0.6); } q += cw; }
    const b = a + TURN / 24; thick(CX + Math.cos(b) * 18, CY + Math.sin(b) * 18, CX + Math.cos(b) * (RAD - 18), CY + Math.sin(b) * (RAD - 18), 0.7, iron[1]);
  });
  // Pillars of black marble.
  for (const x of [16, 152, 182, 384, 414, 552]) {
    for (let y = 0; y < 164; y++) for (let i = 0; i < 15; i++) wall.shade(x - 7 + i, y, marble, 0.8 - Math.abs(i / 15 - 0.62) * 1.5 + (Math.sin(y * 0.13 + i * 0.6 + x) > 0.93 ? 0.35 : 0));
    for (const y of [0, 150]) { wall.gradient(x - 10, y, 21, 8, gold, (u, v) => 0.95 - Math.abs(u - 0.6) - v * 0.3); wall.rect(x - 11, y + 8, 23, 2, gold[5]); wall.rect(x - 11, y + 10, 23, 1, gold[0]); }
  }
  const sconces = []; // candles on the pillars
  for (const x of [16, 152, 182, 384, 414, 552]) { wall.glow(x, 78, 22, halo, (c) => c >= panel[0] && c <= marble[5]); wall.rect(x - 5, 92, 11, 2, gold[4]); wall.rect(x, 92, 1, 10, gold[3]); wall.disc(x, 102, 2, 2, gold[5]); for (const d of [-5, 5]) { wall.rect(x + d - 1, 82, 3, 10, wax[1]); wall.rect(x + d + 1, 82, 1, 10, wax[0]); sconces.push([x + d, 80]); } }
  const shining = [...flame, ...halo, ...pane, ...moon], gloom = '#080418';
  relight(wall, s, { ambient: 0.4, shade: gloom, keep: shining, lights: [...sconces.map(([x, y]) => [x, y + 2, 34, 46, 0.5, '#f89838']), [CX, CY, 118, 104, 0.45, '#7078d0'], ...windows.map((x) => [x, 80, 60, 90, 0.4, '#7078d0'])] });

  const cog = (r, teeth) => Array.from({ length: 6 }, (_, f) => { // six pictures of a wheel turning by one tooth
    const p = new Paint(r * 2 + 2, r * 2 + 2), c = r + 1;
    p.disc(c, c, r, r, (x, y) => { const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r, a = Math.atan2(y + 0.5 - c, x + 0.5 - c) + (f / 6) * (TURN / teeth), t = (((a / TURN) * teeth) % 1 + 1) % 1, arm = (((a / TURN) * 5) % 1 + 1) % 1; if (d > 0.86 && t < 0.5) return; if (d < 0.66 && d > 0.24 && arm > 0.2) return; if (d < 0.1) return; p.shade(x, y, gold, 0.42 - (x - c + y - c) / (r * 5) + (d > 0.8 && d < 0.86 ? 0.2 : 0)); });
    return relight(p, s, { ambient: 0.55, shade: gloom, keep: shining });
  });
  const big = cog(25, 20), small = cog(15, 12);

  // The table, laid for eight, and the chair at its head.
  const front = new Paint(wide(0.8), 92), glasses = []; // y 90..182
  const MID = 374, LEFT = 150, RIGHT = 598;
  for (let y = 14; y < 62; y++) { const w = y < 24 ? 13 + Math.sqrt(y - 14) * 2.2 : 20; for (let x = -w; x <= w; x++) { const e = Math.abs(x) > w - 3 || y < 17; if (e) front.shade(MID + x, y, gold, 0.75 - x / 60); else front.shade(MID + x, y, velvet, 0.62 - Math.abs(x + 4) / 50 + ((x % 7 === 0 && y % 7 === 0) ? 0.5 : 0) - y / 200); } }
  front.disc(MID, 13, 4, 4, gold[5]); for (const d of [-1, 1]) front.disc(MID + d * 17, 17, 3, 3, gold[4]);
  front.rect(LEFT, 58, RIGHT - LEFT, 4, linen[4]); front.rect(LEFT, 61, RIGHT - LEFT, 1, linen[2]);
  for (let x = LEFT; x < RIGHT; x++) { const fall = 25 + Math.sin(x * 0.12) * 1.6; for (let y = 0; y < fall; y++) front.shade(x, 62 + y, linen, 0.46 + Math.sin(x * 0.24 + Math.sin(x * 0.05) * 3) * 0.2 - y / 90); front.set(x, 62 + fall, gold[4]); front.set(x, 63 + fall, gold[2]); for (let y = 64 + fall; y < 92; y++) front.set(x, y, panel[0]); }
  const holder = (x) => { // five arms of gold, black candles
    front.rect(x - 7, 55, 15, 3, gold[4]); front.rect(x - 4, 53, 9, 2, gold[5]); front.column(x - 1, 30, 3, 24, gold); front.disc(x, 42, 3, 3, gold[5]);
    for (const [d, h] of [[-18, 25], [-9, 21], [0, 17], [9, 21], [18, 25]]) { if (d) for (let k = 0; k <= 16; k++) { const q = k / 16; front.rect(x + d * q, 40 + Math.sin(q * Math.PI) * 5 - q * (40 - h - 8), 2, 1, gold[k & 3 ? 4 : 5]); } front.rect(x + d - 2, h + 8, 5, 2, gold[5]); front.rect(x + d - 1, h, 3, 8, wax[1]); front.rect(x + d - 1, h, 1, 8, wax[0]); glasses.push([x + d, 88 + h]); }
  };
  holder(214); holder(306); holder(442); holder(534);
  for (const x of [180, 258, 340, 408, 490, 566]) { front.disc(x, 57, 10, 2.4, linen[3]); front.disc(x, 56.6, 7, 1.4, linen[4]); front.poly([[x - 5, 56], [x + 4, 53], [x + 7, 56], [x - 2, 58.6]], iron[0]); front.set(x + 1, 56, seal[0]); front.set(x + 2, 56, seal[0]); front.rect(x + 13, 51, 1, 6, linen[2]); front.disc(x + 13, 48, 2.4, 3.6, seal[1]); front.rect(x + 11, 46, 1, 3, linen[4]); }
  for (const x of [20, 72, 676, 728]) { front.box(x - 24, 74, 48, 18, [marble[0], marble[2], marble[4]]); front.box(x - 20, 68, 40, 6, [marble[1], marble[3], marble[4]]); front.poly([[x - 6, 48], [x + 6, 48], [x + 9, 60], [x + 5, 68], [x - 5, 68], [x - 9, 60]], (a, b) => front.shade(a, b, gold, 0.8 - Math.abs((a - x) / 9 - 0.25) * 0.7)); for (let k = 0; k < 15; k++) { const a = x - 14 + R() * 28, b = 28 + R() * 20 + Math.abs(a - x) * 0.3; front.line(x, 50, a, b, panel[1]); front.disc(a, b, 4, 3.4, velvet[2]); front.disc(a + 0.6, b - 0.8, 2.4, 2, velvet[k % 3 ? 4 : 5]); } } // black dahlias
  relight(front, s, { ambient: 0.36, shade: gloom, keep: shining, lights: [...[214, 306, 442, 534].map((x) => [x, 26, 84, 56, 0.85, '#f8a048']), [MID, 40, 34, 40, 0.5, '#8878e8']] });

  // Black and white marble. The clock lies on it in moonlight, hours and all.
  const rows = [0, 4, 9, 16, 25, 37, 52];
  const floor = floorOf((t, x, i) => {
    const r = rows.findIndex((q, k) => i >= q && i < (rows[k + 1] ?? 99)), c = Math.floor((x + (r % 2) * 25) / 50), e = (x + (r % 2) * 25) % 50, odd = (c + r) & 1, vein = Math.sin(x * 0.11 + i * 0.5 + Math.sin(x * 0.031 + c) * 5) > 0.965;
    t.shade(x, i, tile, e === 0 || i === rows[r] ? 0.05 : (odd ? 0.16 : 0.68) + (vein ? (odd ? 0.2 : -0.16) : 0) + (e === 1 || i === rows[r] + 1 ? 0.08 : 0) + Math.max(0, Math.cos((x - 600) / 33)) ** 8 * Math.max(0, 0.14 - i / 160));
  });
  const beam = (x, y) => { const v = (y - 26) / 21, u = (x - 600 + v * 26) / (118 + v * 14), d = Math.sqrt(u * u + v * v), a = Math.atan2(v, u) / TURN; if (d > 1) return 0; return d > 0.74 && d < 0.79 || d > 0.95 ? 0.05 : d < 0.74 && d > 0.25 && Math.abs(((a * 12 + 24.5) % 1) - 0.5) < 0.09 ? 0.12 : d > 0.79 && Math.abs(((a * 12 + 24) % 1) - 0.5) > 0.38 ? 0.12 : 0.5; };
  relight(floor, s, { ambient: 0.4, shade: gloom, keep: shining, more: beam, lights: [[600, 24, 170, 36, 0.12, '#8088e8'], ...[400, 510, 690, 800].map((x) => [x, -6, 90, 30, 0.6, '#f8a048'])] });
  const crowd = [[118, 7, 'b'], [176, 12, 'a'], [204, 13, 'b'], [262, 14, 'a'], [290, 10, 'b'], [424, 12, 'b'], [452, 13, 'a'], [506, 14, 'b'], [534, 10, 'a'], [590, 7, 'a']];

  // Between the camera and the fight: a game of chess that nobody has finished.
  const man = (p, x, h, c, top) => { const y = 21 - h; p.disc(x, 20, h * 0.42, 2.6, c[1]); p.poly([[x - h * 0.3, 20], [x - h * 0.12, y + h * 0.42], [x + h * 0.12, y + h * 0.42], [x + h * 0.3, 20]], (a, b) => p.shade(a, b, c, 0.75 - Math.abs((a - x) / h - 0.05) * 2)); p.rect(x - h * 0.22, y + h * 0.36, h * 0.44, 2, c[c.length - 2]); p.disc(x, y + h * 0.2, h * 0.2, h * 0.2, (a, b, u, v) => p.shade(a, b, c, 0.7 - v * 0.3 - u * 0.25)); if (top) { p.rect(x - 1, y - 3, 2, 6, c[c.length - 1]); p.rect(x - 2, y - 2, 4, 1, c[c.length - 1]); } };
  const dark = marble.slice(1), pale = linen.slice(1), chess = (p, x) => { man(p, x, 14, dark); man(p, x + 13, 17, dark, true); man(p, x + 30, 11, pale); };
  const fallen = (p, x) => { man(p, x + 30, 13, dark); p.poly([[x, 16], [x + 14, 13], [x + 15, 20], [x, 20]], (a, b) => p.shade(a, b, pale, 0.9 - (b - 13) / 9)); p.disc(x + 17, 16, 3.6, 3.6, pale[2]); };
  const letter = (p, x) => { const q = [[x, 12], [x + 30, 8], [x + 38, 17], [x + 6, 21]]; p.poly(q, iron[1]); q.forEach((a, i) => p.line(...a, ...q[(i + 1) % 4], gold[3])); p.line(x, 12, x + 19, 16, gold[4]); p.line(x + 19, 16, x + 30, 8, gold[4]); p.disc(x + 19, 15.6, 3, 2.4, seal[0]); p.set(x + 18, 14, linen[4]); };
  const gear = nearBy([[52, chess], [214, letter], [330, fallen], [470, chess], [610, letter], [742, chess], [876, fallen]]);
  const hand = (v, x, y, a, len, w, c) => { const u = Math.cos(a), q = Math.sin(a); for (let r = -10; r < len; r++) { const k = r > len - 12 ? (len - r) / 12 * (w + 2) : r > len - 14 ? w + 2 : w; for (let i = -k; i <= k; i += 0.5) v.plot(Math.round(x + u * r - q * i), Math.round(y + q * r + u * i), c); } };
  return {
    name: 'MIDNIGHT HOUSE', wind: 0.12, colors: s.colors, lamps: [...flame, ...pane], crowdPalette: CROWD_PALETTES[6],
    hours: [
      { all: [1.16, 0.7, 0.74, 0.08], set: [[sky, '#100408', '#280810', '#501020', '#882030', '#c04038', '#e07850'], [moon, '#701820', '#b03028', '#e05838', '#f08850'], [town, '#080208', '#18060c', '#280c14']] }, // the moon goes red
      { all: [1.05, 1, 1.04, 0.2], set: [[sky, '#6078a8', '#8898c0', '#b0a8c8', '#e0b8b8', '#f8d0a0', '#f8e8c0'], [moon, '#d0d0d8', '#e0e0e8', '#f0f0f0', '#f8f8f8'], [town, '#50587c', '#687090', '#8088a0']] }, // breakfast
    ],
    animate(pal, t) {
      const k = [0, 0.1, 0.04, 0.16, 0.06, 0, 0.12, 0.03][(t >> 2) & 7];
      for (const h of halo) pal[h] = blend(s.colors[h - STAGE_BASE], '#180c18', k);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.4, x = Math.round(CX - wx);
      v.layer(back, cam * 0.1, 0);
      const f = (t >> 3) % 6; // works in front of the glass
      v.layer(wall, wx, 0);
      v.layer(big[f], -(x - 74), 118); v.layer(small[5 - f], -(x - 26), 132); v.layer(big[f], -(x + 24), 118); v.layer(small[5 - f], -(x + 4), 104);
      hand(v, x, CY, -Math.PI / 2 + 0.05, 34, 1.5, iron[0]); hand(v, x, CY, -Math.PI / 2 + 0.22 - (t % 7200) / 7200 * 0.21 + ((t % 60) < 4 ? 0.02 : 0), 55, 1, iron[0]);
      for (let j = -4; j <= 4; j++) { const w = Math.round(Math.sqrt(20 - j * j)); v.rect(x - w, CY + j, w * 2 + 1, 1, gold[j < 0 ? 5 : 3]); }
      for (const [a, b] of sconces) lit(v, a - wx, b, t + a * 13, flame);
      watchers(v, crowd, cam, t, excited, 176);
      v.layer(front, cam * 0.8, 90);
      for (const [a, b] of glasses) lit(v, a - cam * 0.8, b, t + a * 7, flame);
      drawFloor(v, cam, floor.px);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 14, colors: [gold[5], gold[4], linen[2]], vx: 0.08, vy: -0.14, size: 1, sway: 12 }); // dust in the light
    },
  };
}
function lit(v, x, y, t, c) {
  x = Math.round(x);
  const f = Math.floor(t / 7) % 4, lean = [0, 1, 0, -1][f];
  v.plot(x, y, c[1]); v.plot(x + 1, y, c[2]); v.plot(x, y - 1, c[0]); v.plot(x + 1, y - 1, c[1]); v.plot(x + lean, y - 2, c[1]); if (f & 1) v.plot(x + lean, y - 3, c[3]);
}
