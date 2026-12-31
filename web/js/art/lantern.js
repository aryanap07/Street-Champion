// The lantern room of the old lighthouse, above a storm. An oil flame burns inside a lens as tall as a
// man, clockwork turns it, and Tess Volt keeps both going until morning. Something out there keeps away
// from the light. The hands on the glass are on the outside, forty metres up.
import { W, blend } from '../gfx.js';
import { text } from '../font.js';
import { Paint, Swatch, STAGE_BASE } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, flow, nearBy, watchers, wide } from './scene.js';

const CX = 317, CY = 66, HORIZON = 86, SILL = 128, TURN = Math.PI * 2; // the lens, and the windows behind it
const PANELS = 8, STEPS = 16, ROUND = 1536; // the lens has eight sides, and goes round in this many ticks

export function lantern() {
  const s = new Swatch();
  const sky = s.ramp(12, '#04070e', '#0a121e', '#162436', '#28405a', '#486884', '#7c9cb0', '#b8d0d4', '#e8f0e0'), sea = s.ramp(9, '#03070c', '#081420', '#102838', '#1c4456', '#346878', '#6c9ca0', '#b0ccc4'), wave = s.add('#081420', '#0c1c2a', '#142c3c', '#1c4050', '#142c3c', '#0c1c2a');
  const iron = s.ramp(8, '#07070a', '#12141a', '#20262e', '#343e48', '#525e66', '#7c8888', '#b0b4a8'), brass = s.ramp(8, '#1c0e06', '#482808', '#80500f', '#b88024', '#e8bc50', '#fcf0b4'), stone = s.ramp(9, '#0a090c', '#17171c', '#28292e', '#3c3e42', '#565856', '#787870');
  const lens = s.ramp(12, '#0c2a2c', '#185048', '#3c8468', '#88b878', '#d8d888', '#fcf0b0', '#fffcec'), fire = s.add('#fffff4', '#fff0a0', '#f8b040', '#e06818'), wood = s.ramp(7, '#0e0806', '#28160e', '#482a18', '#704628', '#9c6c40', '#c89c68');
  const oil = s.ramp(5, '#200808', '#501414', '#8c2820', '#c85038'), coat = s.ramp(6, '#1c1404', '#4c3808', '#8c6c10', '#c8a020', '#f0d050'), rope = s.ramp(5, '#241a10', '#5c4830', '#988058', '#d0b888'), paper = s.add('#f0e8d0', '#b8a888'), mist = s.add('#a8c0c0'), black = s.add('#040408'), far = s.add('#f0b050');
  s.air = [...sky, ...sea, ...wave, ...far];

  // Out there: cloud, the head of land with the house on it, a wreck on the rocks, and the sea.
  const out = new Paint(wide(0.3), SILL + 2);
  for (let y = 0; y < HORIZON; y++) for (let x = 0; x < out.w; x++) {
    const q = Math.sin(x * 0.019 + y * 0.05 + Math.sin(y * 0.09) * 1.4) + Math.sin(x * 0.043 - y * 0.11 + 1.7) * 0.6 + Math.sin(x * 0.11 + y * 0.23) * 0.22, m = Math.hypot((x - 186) / 1.5, y - 40);
    out.shade(x, y, sky, 0.17 + (y / HORIZON) * 0.13 + q * 0.055 + Math.max(0, 1 - m / 62) * (0.24 + q * 0.09));
  }
  out.disc(186, 40, 10, 10, (x, y) => out.shade(x, y, sky, 0.84 - Math.max(0, y - 40 + Math.sin(x * 0.4) * 1.5) * 0.016 - ((x - 183) ** 2 + (y - 37) ** 2 < 9 ? 0.09 : 0)));
  for (let y = HORIZON; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const d = (y - HORIZON) / 44, q = Math.sin(x * (0.16 - d * 0.1) + y * 1.3 + Math.sin(x * 0.03 + y) * 2), glint = Math.max(0, 1 - Math.abs(x - 186) / (14 + d * 40));
    if (q > 0.35 && glint < 0.2) out.set(x, y, wave[(Math.floor(x / 5 + y * 2.4) % 6 + 6) % 6]); else out.shade(x, y, sea, 0.2 + d * 0.1 + q * 0.05 + (q > 0.2 ? glint * 0.5 : 0) + (y === HORIZON ? 0.12 : 0));
  }
  const cliff = (x) => HORIZON - 26 + Math.max(0, x - 74) * 0.5 + Math.sin(x * 0.3) * 1.6 + Math.sin(x * 0.11) * 2.4 + Math.max(0, x - 104) ** 1.6 * 0.2;
  for (let x = 0; x < 128; x++) for (let y = Math.floor(cliff(x)); y < HORIZON + 5; y++) if (y >= 0) out.shade(x, y, sea, y < cliff(x) + 1 ? 0.3 : y > HORIZON + 2 ? 0.55 + Math.sin(x) * 0.2 : 0.03 + ((x * 3 + y * 5) % 9 === 0 ? 0.13 : 0));
  for (const [x, w, h] of [[46, 20, 14], [54, 7, 28], [38, 6, 20]]) { out.rect(x, HORIZON - 24 - h, w, h + 2, black[0]); for (let k = 0; k < (w > 9 ? 0 : 8); k++) out.rect(x + k / 2, HORIZON - 25 - h - k, w - k, 1, black[0]); } out.rect(57, HORIZON - 42, 2, 3, far[0]); // the house with the pointed tower
  for (const [x, w, h] of [[330, 26, 7], [350, 34, 11], [378, 20, 6]]) out.poly([[x, HORIZON + 13], [x + w * 0.3, HORIZON + 13 - h], [x + w * 0.62, HORIZON + 10 - h * 0.7], [x + w, HORIZON + 13]], (i, j) => out.shade(i, j, sea, 0.03 + ((i * 5 + j * 3) % 11 === 0 ? 0.16 : 0)));
  out.poly([[338, 92], [374, 84], [378, 90], [346, 99]], black[0]); for (const [a, b, c, d] of [[350, 90, 343, 58], [362, 88, 358, 62], [341, 68, 353, 65], [357, 70, 364, 68], [343, 60, 374, 85]]) out.line(a, b, c, d, black[0]); // she did not see the light in time
  for (let x = 326; x < 402; x++) if (Math.sin(x * 0.7) + Math.sin(x * 0.23) > -0.4) out.set(x, HORIZON + 13 + Math.round(Math.sin(x * 0.5)), sea[7]);

  // The room: iron ribs, panes on the slant, and a riveted wall as high as a chest.
  const wall = new Paint(wide(0.55), 180), warm = (x, y) => Math.max(0, 1 - Math.hypot((x - CX) / 2.1, y - CY) / 150);
  for (let y = 26; y < SILL; y++) for (let x = 0; x < wall.w; x++) {
    const a = x + 33, d = (y - 26) * 0.98, p = ((a + d) % 50 + 50) % 50, q = ((a - d) % 50 + 50) % 50, c = a % 100, lit = warm(x, y);
    if (c < 7) wall.shade(x, y, iron, [0.1, 0.5, 0.85, 0.66, 0.44, 0.24, 0.06][x < CX ? 6 - c : c] * (0.6 + lit * 0.5)); else if (p < 2 || q < 2 || y === 76 || y === 77) wall.shade(x, y, iron, (p < 1 || q < 1 || y === 76 ? 0.34 : 0.1) + lit * 0.3);
  }
  for (const [hx, hy, d] of [[196, 92, 1], [214, 98, -1], [430, 60, 1]]) { // hands, on the outside
    for (const [a, b] of [[-6, -3], [-3, -7], [0, -8], [3, -6]]) for (let k = 0; k < 6; k++) if ((k * 7 + a) % 4) wall.set(hx + (a + (a * k) / 9) * d, hy + b * 0.5 - k, mist[0]); wall.disc(hx, hy + 2, 5, 4.4, (x, y) => { if ((x + y) & 1 || (x - hx) ** 2 + (y - hy - 2) ** 2 < 8) wall.set(x, y, mist[0]); }); for (let k = 0; k < 4; k++) wall.set(hx + (6 + k) * d, hy - k * 0.6, mist[0]);
    for (let k = 0; k < 16; k++) if (k % 5) wall.set(hx - 2 * d, hy + 6 + k, mist[0]);
  }
  for (let y = 0; y < 26; y++) for (let x = 0; x < wall.w; x++) { // the cupola
    const u = (x - CX) * (1 - (26 - y) / 60), rib = ((u + 50) % 50 + 50) % 50; wall.shade(x, y, iron, rib < 3 ? 0.62 - rib * 0.14 : 0.14 + y * 0.005 + warm(x, y) * 0.22 + (y % 9 === 4 && rib % 8 < 1.4 ? 0.2 : 0));
  }
  wall.gradient(0, 22, wall.w, 5, brass, (u, v, x) => 0.75 - v * 0.6 - Math.abs(x - CX) / 1300);
  for (let y = SILL; y < 180; y++) for (let x = 0; x < wall.w; x++) { const c = (x + 33) % 50, e = Math.min(c, 49 - c, y - SILL - 7); wall.shade(x, y, iron, e < 1 ? 0.12 : e === 1 ? 0.52 : (c === 5 || c === 44) && y % 9 === 3 ? 0.72 : 0.36 + Math.sin(x * 0.17 + Math.sin(y * 0.2)) * 0.03 + (Math.sin(x * 0.4) > 0.86 && Math.sin(y * 0.09 + x) > 0 ? -0.12 : 0)); }
  wall.gradient(0, SILL - 1, wall.w, 7, brass, (u, v, x) => 0.8 - v * 0.75 + (x % 25 === 0 ? 0.2 : 0));

  // The way up: a winding stair, and the oilskins of the keepers before her.
  for (let k = 0; k < 13; k++) { const a = k * 0.5, x = 62 + Math.cos(a) * 34, y = 172 - k * 11, w = 10 + Math.abs(Math.sin(a)) * 18; wall.rect(Math.min(x, 62), y, Math.abs(x - 62) + w * 0.4, 3, iron[Math.sin(a) > 0 ? 5 : 3]); wall.rect(Math.min(x, 62), y + 3, Math.abs(x - 62) + w * 0.4, 1, black[0]); wall.rect(x, y - 20, 1, 20, iron[4]); const n = a + 0.5; wall.line(x, y - 20, 62 + Math.cos(n) * 34, y - 31, brass[5]); wall.line(x, y - 19, 62 + Math.cos(n) * 34, y - 30, brass[2]); }
  wall.column(59, 0, 7, 180, iron);
  for (const [x, l] of [[128, 1], [150, 0.86]]) { wall.rect(x + 9, 90, 2, 6, brass[5]); wall.poly([[x + 3, 98], [x + 10, 93], [x + 17, 98], [x + 22, 132], [x + 20, 160], [x, 160], [x - 2, 132]], (i, j) => wall.shade(i, j, coat, (0.72 - Math.abs(i - x - 7) / 26 - Math.max(0, Math.sin(i * 0.8)) * 0.16) * l)); wall.line(x + 10, 99, x + 10, 159, coat[1]); for (const y of [106, 118, 130]) wall.rect(x + 11, y, 2, 2, iron[6]); wall.poly([[x + 2, 99], [x + 5, 90], [x + 15, 90], [x + 18, 99]], (i, j) => wall.shade(i, j, coat, 0.66 * l - (j - 90) / 30)); }

  // The works: a cabinet of brass and glass. Its wheels are drawn below, because they turn.
  wall.box(436, 70, 102, 104, [wood[1], wood[4], wood[6]]); wall.gradient(430, 62, 114, 9, wood, (u, v) => 0.9 - v * 0.6); wall.poly([[440, 62], [487, 46], [534, 62]], (i, j) => wall.shade(i, j, wood, 0.7 - (j - 46) / 40)); wall.gradient(442, 76, 90, 78, wood, (u, v) => 0.12 + v * 0.1); wall.rect(442, 76, 90, 1, black[0]); wall.box(446, 158, 82, 12, [wood[1], wood[5], wood[6]]); wall.rect(464, 160, 46, 8, brass[5]); text(wall, 'WIND', 471, 161, black[0]);
  wall.disc(487, 56, 4, 4, brass[6]); wall.disc(487, 56, 2, 2, black[0]);
  // Shelves: oil, glass and the log of every night.
  for (const y of [88, 118, 148]) { wall.rect(560, y, 74, 4, wood[5]); wall.rect(560, y, 74, 1, wood[6]); wall.rect(560, y + 4, 74, 2, black[0]); }
  for (const [x, y, k] of [[563, 88, 0], [577, 88, 1], [591, 88, 0], [605, 88, 2], [566, 118, 1], [582, 118, 0]]) { wall.column(x, y - 17, 11, 17, k === 1 ? oil : k ? iron : brass); wall.rect(x + 3, y - 21, 5, 4, brass[3]); wall.rect(x + 2, y - 12, 7, 6, paper[k ? 1 : 0]); }
  for (let k = 0; k < 9; k++) { const h = 14 + (k * 5) % 6; wall.rect(600 + k * 4, 118 - h, 4, h, [oil[2], wood[4], iron[4], coat[2]][k % 4]); wall.rect(600 + k * 4, 118 - h, 1, h, black[0]); wall.rect(601 + k * 4, 122 - h, 3, 1, brass[5]); }
  for (let k = 0; k < 4; k++) wall.disc(572 + k * 16, 140, 7, 7, (x, y, u, v) => wall.shade(x, y, lens, 0.24 + (Math.hypot(u, v) * 3 % 1) * 0.3 - v * 0.1));

  // What the lens stands on.
  const foot = new Paint(120, 60); // x 257, y 116
  foot.gradient(14, 0, 92, 6, brass, (u, v) => 1 - Math.abs(u - 0.4) * 1.2 - v * 0.3); foot.rect(14, 6, 92, 1, black[0]); foot.column(24, 7, 72, 12, iron); for (let k = 0; k < 9; k++) foot.disc(29 + k * 8, 13, 2.6, 2.6, brass[6 - Math.abs(k - 3)]); foot.rect(18, 19, 84, 1, black[0]); foot.gradient(18, 20, 84, 4, brass, (u, v) => 0.9 - Math.abs(u - 0.4) - v * 0.3);
  for (const [x, w] of [[26, 8], [86, 8], [50, 20]]) foot.column(x, 24, w, 32, w > 9 ? iron : brass); foot.gradient(8, 52, 104, 8, iron, (u, v) => 0.8 - Math.abs(u - 0.4) - v * 0.4);

  // The rail round the lamp hides the feet of the watchers. Barrels, rope, a glass to look out with.
  const front = new Paint(wide(0.8), 84); // y 100..184
  for (let x = 6; x < front.w; x += 46) { front.column(x, 40, 5, 44, iron); front.disc(x + 2.5, 41, 3, 3, (i, j, u, v) => front.shade(i, j, brass, 0.75 - (u + v) * 0.35)); for (const k of [15, 27, 39]) { front.rect(x + k - 1, 50, 2, 34, iron[3]); front.rect(x + k - 1, 50, 1, 34, iron[5]); front.disc(x + k, 64, 3, 5, iron[2]); front.disc(x + k, 64, 1.4, 3, black[0]); } }
  front.gradient(0, 45, front.w, 5, brass, (u, v) => 0.95 - v * 0.9); front.rect(0, 74, front.w, 2, iron[4]);
  const barrel = (x) => { front.poly([[x + 3, 34], [x + 35, 34], [x + 39, 58], [x + 35, 84], [x + 3, 84], [x - 1, 58]], (i, j) => front.shade(i, j, wood, 0.82 - Math.abs(i - x - 13) / 30 - ((i - x) % 7 === 0 ? 0.24 : 0))); for (const y of [39, 52, 70]) front.gradient(x, y, 38, 3, iron, (u) => 0.85 - Math.abs(u - 0.35)); front.disc(x + 19, 34, 16, 2.4, wood[1]); text(front, 'OIL', x + 8, 57, black[0]); };
  const glassOn = (x) => { front.line(x + 14, 26, x, 83, wood[4]); front.line(x + 15, 26, x + 1, 83, wood[6]); front.line(x + 16, 26, x + 32, 83, wood[4]); front.line(x + 15, 26, x + 16, 83, wood[3]); for (let k = 0; k < 46; k++) { const r = k < 16 ? 3 : k < 32 ? 4 : 5; for (let j = -r; j <= r; j++) front.shade(x - 8 + k, 28 - k * 0.34 + j, brass, 0.8 - Math.abs(j + 1) / r * 0.6 - (k === 16 || k === 32 ? 0.4 : 0)); } };
  const chest = (x) => { front.gradient(x, 50, 58, 34, wood, (u, v, i, j) => 0.55 - v * 0.2 + ((j - 50) % 11 === 0 ? -0.3 : 0) + Math.sin(i * 0.3 + j) * 0.03); front.gradient(x - 2, 44, 62, 7, wood, (u, v) => 0.92 - v * 0.6); for (const a of [6, 46]) front.rect(x + a, 44, 5, 40, iron[3]); front.box(x + 24, 52, 9, 10, [brass[1], brass[4], brass[6]]); for (let k = 0; k < 3; k++) for (let i = 0; i < 40; i++) front.shade(x + 9 + i, 42 - k * 4 - Math.abs(Math.sin(i * 0.08)) * 2, rope, 0.4 + ((i + k) % 4) * 0.18), front.shade(x + 9 + i, 43 - k * 4 - Math.abs(Math.sin(i * 0.08)) * 2, rope, 0.2 + ((i + k) % 4) * 0.14); };
  const hand = (x) => { front.rect(x + 4, 24, 12, 2, iron[5]); front.disc(x + 10, 20, 5, 5, iron[4]); front.disc(x + 10, 20, 4, 4, 0); front.poly([[x + 2, 30], [x + 5, 25], [x + 15, 25], [x + 18, 30]], iron[4]); front.rect(x + 2, 30, 16, 12, fire[2]); front.rect(x + 5, 31, 10, 10, fire[1]); front.disc(x + 10, 37, 2.4, 4.4, fire[0]); for (const a of [2, 9, 17]) front.rect(x + a, 30, 1, 12, iron[2]); front.rect(x, 42, 20, 3, iron[5]); };
  barrel(40); barrel(88); hand(57); chest(204); glassOn(300); barrel(486); chest(566); hand(600); barrel(690); barrel(738);

  const dark = '#070812', gold = '#f8c860', shine = [...lens, ...fire, ...mist, ...sky, ...sea, ...wave, ...far];
  relight(wall, s, { ambient: 0.3, shade: dark, keep: shine, lights: [[CX, CY + 8, 190, 130, 0.72, gold], [596, 112, 74, 66, 0.55, gold], [487, 112, 84, 74, 0.35, gold], [132, 120, 76, 70, 0.4, gold], [90, 60, 130, 90, 0.2, '#6890b0']] });
  relight(foot, s, { ambient: 0.5, shade: dark, keep: shine, lights: [[60, 0, 80, 60, 0.7, gold]] });
  relight(front, s, { ambient: 0.32, shade: dark, keep: shine, lights: [[374, 10, 230, 90, 0.6, gold], [67, 36, 70, 44, 0.7, '#f0a040'], [610, 36, 70, 44, 0.7, '#f0a040']] });

  // The lens, once for every step of an eighth of a turn. The bull's-eyes come round; the rings above
  // and below them only seem to.
  const half = (y) => (y < 20 ? 18 + 24 * Math.sqrt(Math.max(0, y / 20)) : y < 76 ? 42 : 42 - ((y - 76) / 24) ** 2 * 10), pitch = TURN / PANELS;
  const glass = [], turning = [];
  for (let y = 0; y < 100; y++) for (let w = half(y), x = Math.ceil(45 - w); x < 45 + w; x++) { const a = Math.asin(Math.max(-1, Math.min(1, (x + 0.5 - 45) / w))); glass.push([x, y, a + TURN, Math.cos(a), Math.exp(-((x - 45) ** 2) / 500 - (y - 48) ** 2 / 700)]); }
  for (let n = 0; n < STEPS; n++) {
    const p = new Paint(90, 100); turning.push(p); // x 272, y 18
    for (const [x, y, a, side, near] of glass) {
      const k = (((a + (n / STEPS) * pitch) % pitch) / pitch) - 0.5;
      if (Math.abs(k) > 0.5 - 0.03 / Math.max(0.3, side) || y < 2 || y > 97 || y === 24 || y === 25 || y === 72 || y === 73) { p.shade(x, y, brass, 0.34 + near * 0.55 + side * 0.12); continue; }
      const r = Math.hypot(k * pitch * 42, y - 48.5), band = y > 25 && y < 72, ring = band ? (r < 6 ? 0.9 : ((r - 6) / 4.4) % 1) : ((y + side * (y < 48 ? -4 : 4) + 40) / 5) % 1;
      p.shade(x, y, lens, 0.14 + ring * 0.3 * (0.5 + side * 0.5) + near * 0.62 + (band && r < 6 ? 0.16 * side : 0));
    }
  }
  // The wheels of the clockwork, each once for every step between two teeth.
  const wheel = (r, teeth, spokes, n) => { const p = new Paint(r * 2 + 6, r * 2 + 6), c = r + 3; for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + (n / 6 / teeth) * TURN, tooth = Math.cos(a * teeth) > 0, arm = Math.abs(((a / TURN) * spokes % 1 + 1.5) % 1 - 0.5) * d * TURN / spokes < 2; if (d < r + (tooth ? 2 : 0) && (d > r - 5 || d < 5 || arm)) p.shade(x, y, brass, d < 2 ? 0.05 : 0.5 - (dx + dy) / r * 0.22 + (Math.abs(d - r + 5) < 1 ? -0.2 : 0)); } return p; };
  const works = [[472, 102, 22, 26, 5, 1], [505, 122, 15, 18, 4, -1], [468, 136, 11, 13, 3, -1], [514, 95, 10, 12, 3, -1]].map(([x, y, r, teeth, spokes, way]) => ({ x: x - r - 3, y: y - r - 3, way, frames: Array.from({ length: 6 }, (_, n) => wheel(r, teeth, spokes, n)) })); // spokes jump back a tooth: too slow to notice

  // Slate, and a ring of brass let into it right under the lamp, marked like a compass.
  const rows = [0, 5, 12, 22, 36, 60];
  const floor = floorOf((t, x, i) => {
    const r = rows.findIndex((q, k) => i >= q && i < rows[k + 1]), a = x + (r % 2) * 34, e = a % 68, c = Math.floor(a / 68), y = i - rows[r]; t.shade(x, i, stone, e < 1 || y === 0 ? 0.1 : 0.44 + ((c * 5 + r * 3) % 4) * 0.045 + (e === 1 || y === 1 ? 0.12 : 0) + Math.sin(x * 0.09 + i * 0.7 + Math.sin(x * 0.02) * 4) * 0.035);
  });
  for (let i = 0; i < floor.h; i++) for (let x = 380; x < 820; x++) {
    const v = (i - 24) / 21, u = (x + 0.5 - 600) / 190, d = Math.hypot(u, v), a = (Math.atan2(v, u) / TURN + 1) * 32, k = Math.abs((a + 0.5) % 1 - 0.5), main = Math.round(a) % 8 === 0;
    if ((d > 0.94 && d < 1) || (d > 0.72 && d < 0.75) || (d > 0.75 && d < 0.94 && k < (main ? 0.24 : 0.07))) floor.shade(x, i, brass, main && k < 0.24 && d < 0.94 && d > 0.75 ? 0.66 : 0.5);
  }
  relight(floor, s, { ambient: 0.36, shade: dark, keep: shine, lights: [[600, 4, 330, 52, 0.85, gold], [120, 14, 170, 40, 0.5, '#f0a040'], [1040, 14, 200, 40, 0.5, '#f0a040']] });

  const crowd = [[76, 12, 'a'], [150, 11, 'b'], [196, 15, 'a'], [262, 9, 'b'], [330, 14, 'a'], [398, 11, 'b'], [474, 13, 'a'], [540, 10, 'b'], [616, 12, 'a'], [690, 15, 'b']];
  const coil = (p, x) => { for (let k = 3; k >= 0; k--) for (let q = 0; q < 150; q++) { const a = q * 0.042; for (const w of [0, 1, 2]) p.shade(x + 24 + Math.cos(a) * (21 - k * 1.4), 16 - k * 3 + Math.sin(a) * 4 + w, rope, 0.7 - w * 0.25 + (q % 4 === 0 ? -0.25 : 0)); } };
  const can = (p, x) => { p.gradient(x, 7, 20, 14, brass, (u) => 0.85 - Math.abs(u - 0.3)); p.rect(x + 2, 4, 16, 3, brass[3]); for (let k = 0; k < 16; k++) p.rect(x + 19 + k, 15 - k * 0.8, 2, 2, brass[5]); p.rect(x + 7, 1, 7, 1, brass[5]); p.rect(x + 7, 1, 1, 3, brass[5]); p.rect(x + 13, 1, 1, 3, brass[5]); };
  const log = (p, x) => { p.poly([[x, 18], [x + 6, 9], [x + 27, 12], [x + 25, 21]], (i, j) => p.set(i, j, paper[(j + i) % 7 ? 0 : 1])); p.poly([[x + 27, 12], [x + 48, 9], [x + 52, 18], [x + 25, 21]], paper[0]); for (let k = 0; k < 3; k++) { p.line(x + 6, 12 + k * 2, x + 22, 14 + k * 2, wood[3]); if (k < 2) p.line(x + 31, 14 + k * 2, x + 46, 12 + k * 2, wood[3]); } p.line(x - 1, 19, x + 25, 22, oil[2]); p.line(x + 25, 22, x + 53, 19, oil[2]); }; // the last line is not finished
  const gear = nearBy([[60, coil], [230, can], [400, log], [620, coil], [770, can], [900, coil]]);

  // Where the light lies, the sky and the sea are brighter by some steps.
  const brighter = (n) => { const m = new Uint16Array(STAGE_BASE + 256).map((_, i) => i); for (const run of [sky, sea]) run.forEach((c, i) => { m[c] = run[Math.min(run.length - 1, i + n)]; }); wave.forEach((c, i) => { m[c] = sea[Math.min(sea.length - 1, [1, 2, 3, 4, 3, 2][i] + n)]; }); m[black[0]] = sea[1]; return m; };
  const by = [1, 2, 3, 4].map(brighter);
  const beam = (v, x0, turn) => { // one beam; sin says how far to the side it points, cos how far out to sea
    const side = Math.sin(turn), out = Math.cos(turn); if (out < -0.12) return;
    const len = 60 + Math.abs(side) * 330, dir = side < 0 ? -1 : 1, fade = Math.min(1, (out + 0.12) * 3), slope = -0.05 + out * 0.1;
    for (let d = 20; d < len; d++) {
      const x = Math.round(x0 + d * dir); if (x < 0 || x >= W) continue;
      const w = (6 + d * (0.1 + out * 0.16)), mid = CY + d * slope, k = fade * Math.min(1, (len - d) / 90);
      for (let y = Math.max(0, Math.round(mid - w)); y < Math.min(SILL, mid + w); y++) { const e = (1 - ((y - mid) / w) ** 2) * k * 4.6, n = Math.min(4, Math.floor(e + ((x + y) & 1) * 0.5)); if (n > 0) { const o = (y + v.down) * W + x; if (y + v.down >= 0 && y + v.down < 224) v.px[o] = by[n - 1][v.px[o]] ?? v.px[o]; } }
    }
  };
  return {
    name: 'THE LAST LIGHT', wind: 0.1, colors: s.colors, lamps: [...lens, ...fire, ...far], crowdPalette: CROWD_PALETTES[5],
    hours: [
      { all: [0.66, 0.72, 0.9, 0.14], set: [[sky, '#020408', '#060b12', '#0e1822', '#1a2c38', '#30505c', '#5c8084', '#98b4ac', '#d0dcc8'], [sea, '#010406', '#040c12', '#081a20', '#10302f', '#204c4a', '#4c7c70', '#90ac98']] }, // the worst of the storm
      { all: [1.06, 0.88, 0.82, 0.06], set: [[sky, '#1c1428', '#3c2440', '#743c50', '#b86450', '#e89c60', '#f8cc88', '#f8e8c0', '#fcf8e8'], [sea, '#100e1c', '#241c34', '#443450', '#7c5464', '#b88070', '#e8b48c', '#f8e0b8'], [wave, '#241c34', '#302440', '#4c3a54', '#74505f', '#4c3a54', '#302440']] }, // morning. she kept it burning
    ],
    animate(pal, t) {
      flow(pal, s.colors, wave, t >> 3);
      const flick = Math.sin(t * 0.21) * Math.sin(t * 0.083) * 0.5 + 0.5; for (const c of fire.slice(1)) pal[c] = blend(s.colors[c - STAGE_BASE], '#c05010', flick * 0.16);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.55, at = (x) => Math.round(x - Math.round(wx)), fx = cam * 0.3, n = t % 2600, up = n < 700 ? Math.sin((n / 700) * Math.PI) * 9 : 0;
      v.layer(out, fx, 0);
      if (up > 0.5) for (let x = -34; x <= 34; x++) for (const [m, w, h] of [[0, 20, 1], [-24, 9, 0.5], [23, 8, 0.4]]) { const y = up * h * (1 - ((x - m) / w) ** 2); if (y > 0) for (let k = 0; k < y; k++) v.plot(Math.round(x + 262 + n * 0.02 - fx), HORIZON + 16 - k, black[0]); } // not a rock
      const turn = ((t % ROUND) / ROUND) * TURN; beam(v, at(CX), turn); beam(v, at(CX), turn + Math.PI);
      for (let i = 0; i < 54; i++) { const x = ((i * 83 - t * 3.1 - wx * 0.4) % (W + 30) + W + 30) % (W + 30) - 15, y = (i * 47 + t * (4.6 + (i % 3))) % SILL; for (let k = 0; k < 5; k++) v.plot(Math.round(x + k * 0.7), Math.round(y - k), sky[i % 3 ? 5 : 7]); } // rain, blown in from the sea
      v.layer(wall, wx, 0);
      for (const w of works) v.layer(w.frames[(((t >> 3) * w.way) % 6 + 6) % 6], wx - w.x, w.y);
      const step = Math.floor((t % ROUND) / ROUND * PANELS * STEPS) % STEPS;
      v.layer(turning[step], wx - 272, 18);
      for (let y = -9; y < 9; y++) { const w = Math.max(0, 3.4 * Math.sqrt(1 - (y / 9) ** 2) - (y < 0 ? -y * 0.18 : 0)), q = Math.round(Math.sin(t * 0.16 + y * 0.3) * (y < 0 ? 0.8 : 0)); v.rect(Math.round(at(CX) - w) + q, CY + y + 2, Math.max(1, Math.round(w * 2)), 1, fire[Math.abs(y) < 4 ? 0 : 1]); }
      v.layer(foot, wx - 257, 116);
      watchers(v, crowd, cam, t, excited, 180);
      v.layer(front, cam * 0.8, 100);
      drawFloor(v, cam, floor.px);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 9, colors: [brass[5], paper[1], brass[3]], vx: 0.12, vy: 0.1, size: 1, sway: 10 });
    },
  };
}
