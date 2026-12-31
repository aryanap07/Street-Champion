// The records room of the old police station, after midnight. Adrian Frost keeps the files of the
// missing here. It rains, and now and then somebody stands behind the glass of the door.
import { blend } from '../gfx.js';
import { text } from '../font.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, nearBy, watchers, wide } from './scene.js';

const PANE = { x: 317, r: 56, top: 60, foot: 132 }, DOOR = 74, LAMPS = [118, 362, 604]; // the great window; the door; where the lamps hang
const inPane = (x, y, m = 0) => (y >= PANE.top ? Math.abs(x + 0.5 - PANE.x) < PANE.r + m && y < PANE.foot + m : (x + 0.5 - PANE.x) ** 2 + (y - PANE.top) ** 2 < (PANE.r + m) ** 2);

export function records() {
  const s = new Swatch(), R = rng(29);
  const sky = s.ramp(8, '#050914', '#0c1830', '#183052', '#2c5080', '#5080a8', '#90b0c8'), moon = s.add('#f0f4f0', '#c0d0dc', '#8098b0'), pane = s.add('#a8c8e0', '#6890b8');
  const wall1 = s.ramp(7, '#07080e', '#10131d', '#1c2231', '#2c3446', '#424c60', '#606c7c'), wood = s.ramp(9, '#0c0707', '#1c100c', '#341e14', '#50301e', '#74492c', '#9c6c42', '#c89a68');
  const brass = s.ramp(6, '#241408', '#583810', '#a07024', '#dcb050', '#f8ecb8'), shade = s.ramp(5, '#04140e', '#0a3424', '#166444', '#40a874', '#b0f0c8'), paper = s.ramp(7, '#282420', '#544c40', '#888068', '#c0b898', '#f0ead4');
  const cork = s.ramp(5, '#20130c', '#442a18', '#6c4628', '#906840'), iron = s.ramp(6, '#080a10', '#181c26', '#303846', '#525e6c', '#8c98a4'), cloth = s.ramp(6, '#120e0c', '#2c241c', '#50422e', '#7c684a', '#a89068');
  const string = s.add('#e03838', '#881820'), black = s.add('#06040a', '#1c1624', '#3c3048'), glow = s.add('#fff8e0', '#f8d890'), glass = s.ramp(6, '#40200c', '#8c4c18', '#d08830', '#f0c068', '#f8e0a0'), seen = s.ramp(6, '#40200c', '#8c4c18', '#d08830', '#f0c068', '#f8e0a0');
  const board = s.ramp(9, '#080608', '#180f0e', '#2c1b16', '#442b20', '#60402c', '#84603f', '#b08c60');
  const beam = s.ramp(6, '#0c101c', '#1a2438', '#2c3c58', '#48607e');
  s.air = [...sky, ...moon];

  const wall = new Paint(wide(0.55), 180);
  for (let y = 0; y < 180; y++) for (let x = 0; x < wall.w; x++) { // paper above, panels below
    if (y < 118) wall.shade(x, y, wall1, 0.5 - y / 520 + (x % 16 === 0 ? -0.12 : 0) + ((x % 16 === 8 && (y >> 2) % 4 === 1) || ((x + 8) % 16 === 8 && (y >> 2) % 4 === 3) ? 0.13 : 0) + Math.sin(x * 0.031 + y * 0.05) * 0.03);
    else { const e = x % 40, d = Math.min(e, 39 - e, y - 122, 176 - y); wall.shade(x, y, wood, y < 122 ? 0.7 - (y - 118) * 0.14 : d < 2 ? 0.46 : d === 4 ? (e < 20 ? 0.2 : 0.6) : 0.36 + Math.sin(x * 0.9 + Math.sin(y * 0.12) * 2) * 0.04); }
  }
  wall.gradient(0, 0, wall.w, 8, wood, (u, v) => 0.7 - v * 0.5); // the cornice

  // The great window: rain, the town asleep, and the name of the room, read from the wrong side.
  const { x: cx } = PANE;
  for (let y = 0; y < 140; y++) for (let x = cx - 66; x < cx + 66; x++) if (inPane(x, y)) wall.shade(x, y, sky, 0.2 + (y / 132) ** 1.5 * 0.62); else if (inPane(x, y, 7)) wall.shade(x, y, wood, inPane(x, y, 1.5) ? 0.16 : inPane(x, y, 5) ? 0.62 - (x - cx) / 260 : 0.3);
  const within = (x, y, c) => { if (inPane(x, y)) wall.set(x, y, c); };
  wall.disc(cx - 22, 40, 17, 17, (x, y, u, v) => within(x, y, moon[u * 0.6 + v * 0.8 > 0.55 ? 1 : 0])); for (const [a, b, r] of [[16, 45, 4], [27, 56, 5], [26, 43, 2.5]]) wall.disc(cx - 44 + a, b - 10, r, r * 0.8, (x, y) => within(x, y, moon[1]));
  for (let x = cx - 60; x < cx + 60;) { // towers, chimneys, and one window that is still lit
    const w = 7 + Math.floor(R() * 12), h = 16 + R() * 26; for (let i = x; i < x + w; i++) for (let y = 132 - h; y < 132; y++) within(i, y, sky[i > x + w - 2 ? 2 : 1]);
    if (R() < 0.45) for (let k = 0; k < 9; k++) for (let i = -k / 2; i <= k / 2; i++) within(x + w / 2 + i, 123 - h + k, sky[1]); x += w + 1;
  }
  within(cx - 31, 118, glass[4]); within(cx - 31, 119, glass[4]); within(cx - 30, 118, glass[4]); within(cx - 30, 119, glass[4]);
  for (const x of [-28, 0, 28]) for (let y = 0; y < 132; y++) for (const k of [0, 1]) within(cx + x + k - 1, y, wood[k ? 1 : 3]);
  for (const y of [59, 95]) for (let x = cx - 60; x < cx + 60; x++) { within(x, y, wood[4]); within(x, y + 1, wood[2]); within(x, y + 2, wood[0]); }
  for (const [str, y] of [['MISSING', 72], ['PERSONS', 82]]) { const t = new Paint(56, 8); text(t, str, 0, 0, 1); for (let j = 0; j < 8; j++) for (let i = 0; i < 56; i++) if (t.get(55 - i, j)) { within(cx - 28 + i + 1, y + j + 1, sky[0]); within(cx - 28 + i, y + j, brass[4]); } }
  wall.box(cx - 68, 132, 136, 6, [wood[1], wood[5], wood[7]]);

  // The door. Its glass is frosted, and there is a light in the corridor.
  wall.rect(DOOR - 30, 44, 60, 136, wood[1]); wall.box(DOOR - 28, 46, 56, 134, [wood[2], wood[5], wood[6]]); wall.gradient(DOOR - 24, 50, 48, 130, wood, (u, v, X, Y) => 0.42 + Math.sin(X * 0.8 + Math.sin(Y * 0.1) * 2) * 0.05);
  const man = (x, y) => { const u = x - DOOR - 3, v = y - 60; return (Math.abs(u) < 6 && v > 8 && v < 24 && u * u * 1.5 + (v - 16) ** 2 < 66) || (v >= 7 && v < 10 && Math.abs(u) < 11) || (v > 1 && v < 8 && Math.abs(u) < 6.5 - (v < 3 ? 1 : 0)) || (v >= 23 && Math.abs(u) < Math.min(17, 5 + (v - 22) * 2.2)); }; // hat, head and shoulders
  for (let y = 56; y < 116; y++) for (let x = DOOR - 19; x < DOOR + 19; x++) { const l = 0.72 - Math.hypot((x - DOOR + 6) / 60, (y - 78) / 70) * 0.62 + ((x * 7 + y * 11) % 5) * 0.02; wall.shade(x, y, man(x, y) ? seen : glass, l); }
  for (const [a, b, w, h] of [[-21, 54, 42, 2], [-21, 116, 42, 2], [-21, 54, 2, 64], [19, 54, 2, 64]]) wall.rect(DOOR + a, b, w, h, wood[2]); wall.box(DOOR - 18, 126, 36, 44, [wood[6], wood[3], wood[1]]);
  text(wall, 'NIGHT', DOOR - 20, 98, black[0]); text(wall, 'DESK', DOOR - 16, 107, black[0]); wall.disc(DOOR + 21, 122, 3, 3, (x, y, u, v) => wall.shade(x, y, brass, 0.7 - (u + v) * 0.4));

  // The board: faces, dates, and red string. All of it leads to the same black letter.
  const B = { x: 142, y: 48, w: 104, h: 66 }, hub = [B.x + 53, B.y + 34];
  wall.rect(B.x + 2, B.y + 3, B.w, B.h, wall1[0]); wall.box(B.x - 3, B.y - 3, B.w + 6, B.h + 6, [wood[2], wood[6], wood[8]]); wall.gradient(B.x, B.y, B.w, B.h, cork, (u, v, x, y) => 0.62 + ((x * 13 + y * 7) % 11) * 0.03 - v * 0.15);
  const faces = [[5, 5], [23, 8], [43, 4], [66, 7], [86, 4], [6, 27], [84, 26], [8, 48], [27, 46], [64, 47], [85, 48]], pin = ([a, b]) => [B.x + a + 6, B.y + b + 1];
  for (const [a, b, w] of [[24, 27, 13], [68, 28, 12], [46, 53, 12]]) { wall.rect(B.x + a, B.y + b, w, 14, paper[4]); for (let k = 3; k < 12; k += 2) wall.rect(B.x + a + 2, B.y + b + k, w - 4 - (k % 4), 1, paper[2]); }
  for (const [n, [a, b]] of faces.entries()) { // photographs: some smile
    const x = B.x + a, y = B.y + b, hair = [wood[1], wood[5], black[1], cloth[4], wood[3]][n % 5];
    wall.rect(x, y, 13, 16, paper[6]); wall.rect(x + 1, y + 1, 11, 11, n % 3 ? iron[3] : wall1[4]); wall.disc(x + 6.5, y + 6, 3.6, 4, hair); if (n % 2) wall.rect(x + 3, y + 6, 7, 5, hair); wall.disc(x + 6.5, y + 6.6, 2.4, 3, wood[7]); wall.rect(x + 3, y + 10, 7, 2, [string[1], sky[4], paper[3]][n % 3]); wall.rect(x + 5, y + 6, 1, 1, black[0]); wall.rect(x + 8, y + 6, 1, 1, black[0]); wall.rect(x + 3, y + 13, 7, 1, paper[2]);
  }
  for (const f of faces) { const [x, y] = pin(f); wall.line(x, y + 1, hub[0], hub[1] + 1, wood[1]); wall.line(x, y, hub[0], hub[1], string[0]); wall.rect(x - 1, y - 1, 2, 2, string[0]); }
  wall.rect(hub[0] - 11, hub[1] - 7, 22, 15, black[0]); wall.rect(hub[0] - 10, hub[1] - 6, 20, 13, black[1]); wall.line(hub[0] - 10, hub[1] - 6, hub[0], hub[1] + 1, black[2]); wall.line(hub[0] + 9, hub[1] - 6, hub[0], hub[1] + 1, black[2]);
  wall.disc(hub[0], hub[1] + 1, 3.6, 3.6, brass[4]); wall.disc(hub[0] + 1.6, hub[1] + 0.4, 2.8, 2.8, black[1]); // sealed with a moon

  // Drawers up to the ceiling. Every one is somebody.
  const drawers = (x0, cols) => {
    wall.rect(x0 - 5, 20, cols * 21 + 10, 160, wood[1]); for (const x of [x0 - 5, x0 + cols * 21]) wall.column(x, 20, 5, 160, wood.slice(1, 8)); wall.gradient(x0 - 8, 14, cols * 21 + 16, 8, wood, (u, v) => 0.85 - v * 0.6);
    for (let r = 0; r < 11; r++) for (let c = 0; c < cols; c++) {
      const x = x0 + c * 21, y = 24 + r * 14, open = (r * 5 + c * 7 + x0) % 17 === 3; wall.gradient(x, y, 20, 13, wood, (u, v, X, Y) => 0.5 + ((r * 3 + c * 5) % 4) * 0.03 + Math.sin(Y * 1.4 + Math.sin(X * 0.2) + r) * 0.05); wall.rect(x, y, 20, 1, wood[6]); wall.rect(x, y + 12, 20, 1, wood[1]); wall.rect(x + 19, y, 1, 13, wood[2]);
      wall.rect(x + 5, y + 2, 10, 5, brass[2]); wall.rect(x + 6, y + 3, 8, 3, (r * 7 + c) % 6 ? paper[5] : paper[2]); wall.rect(x + 7, y + 4, 5, 1, paper[1]); wall.rect(x + 7, y + 9, 6, 2, brass[4]); wall.rect(x + 7, y + 11, 6, 1, wood[0]);
      if (open) { wall.rect(x, y, 20, 5, black[0]); for (let k = 0; k < 6; k++) wall.rect(x + 2 + k * 3, y - 2 + (k * 5) % 4, 2, 8, paper[k % 2 ? 4 : 6]); wall.box(x - 1, y + 4, 22, 14, [wood[1], wood[6], wood[8]]); wall.rect(x + 5, y + 7, 10, 5, paper[5]); wall.rect(x + 7, y + 14, 6, 2, brass[5]); }
    }
  };
  drawers(390, 5); drawers(-12, 2);
  wall.rect(386, 30, 112, 2, brass[3]); for (const y of [44, 58, 72, 86, 100, 114, 128, 142, 156, 170]) { wall.rect(456 + (y - 30) * 0.12, y, 20, 2, wood[7]); wall.rect(456 + (y - 30) * 0.12, y + 2, 20, 1, wood[0]); } // the ladder on its rail
  for (const x of [454, 475]) for (let y = 30; y < 180; y++) { const i = Math.round(x + (y - 30) * 0.12); wall.rect(i, y, 2, 1, wood[7]); wall.set(i + 2, y, wood[1]); }

  // Shelves of evidence, and a clock that stopped when he promised.
  wall.disc(566, 64, 17, 17, wood[1]); wall.disc(566, 64, 16, 16, (x, y, u, v) => wall.shade(x, y, brass, 0.6 - (u + v) * 0.3)); wall.disc(566, 64, 13, 13, paper[6]); for (let k = 0; k < 12; k++) wall.rect(566 + Math.cos(k * 0.5236) * 11, 64 + Math.sin(k * 0.5236) * 11, 1, 1, black[0]); wall.line(566, 64, 566, 55, black[0]); wall.line(566, 64, 558, 64, black[0]);
  for (const y of [112, 146]) { wall.rect(516, y, 108, 4, wood[6]); wall.rect(516, y, 108, 1, wood[8]); wall.rect(516, y + 4, 108, 2, wood[0]); }
  for (const [x, y, w, h, n] of [[520, 92, 24, 20, '14'], [547, 96, 22, 16, '3'], [572, 90, 26, 22, '207'], [601, 95, 20, 17, '9'], [518, 126, 26, 20, '41'], [549, 124, 24, 22, '88'], [580, 128, 22, 18, '6'], [604, 125, 18, 21, '52']]) { wall.gradient(x, y, w, h, cloth, (u, v) => 0.72 - u * 0.25 - v * 0.2); wall.rect(x - 1, y, w + 2, 4, cloth[5]); wall.rect(x - 1, y + 4, w + 2, 1, cloth[1]); wall.rect(x + w / 2 - 3, y + 6, 6, 2, black[0]); text(wall, n, x + w / 2 - n.length * 4, y + 10, black[0]); }

  // The desks of those who work at night hide the feet of the watchers.
  const front = new Paint(wide(0.8), 84); // y 100..184
  const desk = (x, w) => {
    front.gradient(x + 3, 47, w - 6, 37, wood, (u, v, X, Y) => 0.42 - v * 0.12 + Math.sin(Y * 0.9 + Math.sin(X * 0.1) * 2) * 0.05); for (const a of [6, w - 30]) for (const y of [51, 62, 73]) { front.box(x + a, y, 24, 9, [wood[1], wood[4], wood[6]]); front.rect(x + a + 9, y + 4, 6, 2, brass[3]); }
    front.rect(x + 32, 52, w - 64, 32, wood[0]); front.rect(x, 42, w, 5, wood[5]); front.rect(x, 42, w, 1, wood[8]); front.rect(x, 47, w, 1, wood[0]);
  };
  const lamp = (x) => { front.column(x + 13, 26, 3, 15, brass); front.disc(x + 14.5, 41, 8, 2.4, brass[2]); front.rect(x + 8, 40, 13, 1, brass[4]); front.poly([[x + 4, 17], [x + 25, 17], [x + 30, 26], [x - 1, 26]], (i, j) => front.shade(i, j, shade, 0.9 - Math.abs(i - x - 11) / 34 - (j - 17) / 40)); front.rect(x, 26, 30, 1, glow[1]); front.rect(x + 3, 27, 24, 1, glow[0]); };
  const machine = (x) => { front.poly([[x + 2, 42], [x + 32, 42], [x + 28, 31], [x + 6, 31]], (i, j) => front.shade(i, j, iron, 0.6 - (j - 31) / 24)); front.gradient(x, 26, 34, 5, iron, (u, v) => 0.95 - v); front.rect(x + 8, 12, 18, 14, paper[6]); for (let k = 15; k < 25; k += 2) front.rect(x + 10, k, 14 - (k % 3) * 3, 1, paper[2]); for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) front.rect(x + 7 + k * 3 - r, 34 + r * 3, 2, 1, paper[5]); };
  const files = (x, n) => { for (let k = 0; k < n; k++) { const o = (k * 5) % 7; front.rect(x + o, 38 - k * 4, 28, 4, k % 3 === 1 ? cloth[4] : paper[4]); front.rect(x + o, 38 - k * 4, 28, 1, paper[6]); front.rect(x + o, 41 - k * 4, 28, 1, paper[1]); } };
  const phone = (x) => { front.poly([[x, 42], [x + 20, 42], [x + 15, 32], [x + 5, 32]], (i, j) => front.shade(i, j, iron, 0.42 - (i - x) / 80)); front.disc(x + 10, 37, 4, 3.4, paper[4]); front.disc(x + 10, 37, 1.6, 1.4, black[0]); front.rect(x - 1, 28, 22, 3, iron[2]); front.rect(x - 2, 28, 5, 5, iron[2]); front.rect(x + 17, 28, 5, 5, iron[2]); front.rect(x - 1, 28, 22, 1, iron[5]); };
  const stand = (x) => { // his coat, his hat, and the holster he does not wear
    front.column(x, 2, 3, 80, wood); front.rect(x - 9, 81, 21, 3, wood[5]); front.line(x - 8, 8, x + 11, 8, wood[7]); front.poly([[x - 7, 10], [x + 8, 10], [x + 14, 36], [x + 12, 70], [x - 11, 70], [x - 13, 36]], (i, j) => front.shade(i, j, cloth, 0.82 - Math.abs(i - x + 3) / 26 - Math.max(0, Math.sin(i * 0.7)) * 0.16)); front.line(x + 1, 12, x + 1, 69, cloth[1]); front.rect(x - 12, 38, 25, 3, cloth[2]); front.rect(x - 1, 38, 4, 3, brass[4]); front.poly([[x - 7, 10], [x + 8, 10], [x + 3, 21], [x - 3, 21]], cloth[2]);
    front.disc(x + 1, 5, 12, 2.6, iron[2]); front.poly([[x - 6, 4], [x - 5, -5], [x + 7, -5], [x + 8, 4]], (i, j) => front.shade(i, j, iron, 0.55 - (i - x) / 30)); front.rect(x - 6, 2, 14, 2, black[0]);
  };
  desk(8, 126); lamp(18); files(56, 4); phone(100); stand(166); desk(208, 118); machine(226); files(280, 6); desk(430, 122); lamp(444); machine(492); stand(590); desk(622, 128); files(636, 5); phone(684); lamp(712);

  const dark = '#070814', shine = [...glow, ...glass, ...seen, ...pane], warm = '#f0b468', cold = '#6890c8';
  relight(wall, s, { ambient: 0.27, shade: dark, keep: [...shine, ...sky, ...moon, ...string], lights: [[cx, 78, 104, 100, 0.42, cold], [DOOR, 86, 62, 76, 0.55, '#e89038'], [194, 78, 78, 62, 0.72, warm], [444, 92, 84, 92, 0.62, warm], [570, 96, 74, 72, 0.6, warm]] });
  relight(front, s, { ambient: 0.34, shade: dark, keep: [...shine, ...string], lights: [[33, 34, 74, 40, 0.75, warm], [459, 34, 78, 40, 0.75, warm], [727, 34, 74, 40, 0.75, warm], [262, 20, 100, 60, 0.4, warm], [374, 30, 110, 70, 0.3, cold]] });

  // Lamps of green enamel on long wires.
  const hung = new Paint(wide(0.7), 72);
  for (const x of LAMPS) { hung.rect(x, 0, 1, 42, black[2]); hung.gradient(x - 3, 40, 7, 5, brass, (u) => 0.9 - Math.abs(u - 0.3)); hung.poly([[x - 6, 45], [x + 7, 45], [x + 24, 57], [x - 23, 57]], (i, j) => hung.shade(i, j, shade, 0.72 - Math.abs(i - x + 6) / 40 - (j - 45) / 60)); hung.rect(x - 23, 57, 47, 1, shade[4]); hung.disc(x + 0.5, 58, 17, 2.6, glow[1]); hung.disc(x + 0.5, 58, 11, 1.8, glow[0]); }

  // Oak in a herring-bone, worn by the same few steps. The window lies on it in cold light.
  const rows = [0, 4, 9, 16, 25, 37, 60];
  const floor = floorOf((t, x, i) => {
    const r = rows.findIndex((q, k) => i >= q && i < rows[k + 1]), h = rows[r + 1] - rows[r], d = (i - rows[r]) / h, a = x + (r % 2 ? 1 - d : d) * 26 + 400, c = Math.floor(a / 15), e = Math.floor(a) % 15;
    t.shade(x, i, board, e === 0 || i === rows[r] ? 0.12 : 0.5 + ((c * 7 + r * 11) % 5) * 0.045 + (r % 2 ? 0.05 : 0) + (e === 1 ? 0.1 : 0) + Math.sin(a * 0.8 + c) * 0.03 - (i < 3 ? 0.2 : 0));
  });
  relight(floor, s, { ambient: 0.4, shade: dark, keep: shine, lights: [[600, 8, 150, 40, 0.5, cold], [330, 22, 170, 36, 0.6, warm], [880, 22, 170, 36, 0.6, warm], [1160, 20, 150, 36, 0.4, warm], [80, 20, 150, 36, 0.4, warm]] });
  for (let i = 3; i < floor.h; i++) for (const [a, b] of [[-74, -40], [-34, -2], [4, 36], [42, 76]]) for (let x = Math.ceil(600 + a * (1 + i / 60)); x < 600 + b * (1 + i / 60); x++) { // and through the bars
    const r = rows.findIndex((q, k) => i >= q && i < rows[k + 1]), d = (i - rows[r]) / (rows[r + 1] - rows[r]), q = x + (r % 2 ? 1 - d : d) * 26 + 400, c = Math.floor(q / 15);
    if (i < 21 || i > 24) floor.shade(x, i, beam, Math.floor(q) % 15 === 0 || i === rows[r] ? 0.2 : 0.62 + ((c * 7 + r * 11) % 5) * 0.06 - i / 130);
  }

  const crowd = [[44, 12, 'a'], [128, 14, 'b'], [188, 10, 'a'], [252, 9, 'b'], [302, 0, 'a'], [404, 2, 'b'], [470, 10, 'a'], [560, 12, 'b'], [612, 4, 'a'], [690, 14, 'b']];
  const pile = (p, x) => { for (const [a, b, d] of [[0, 17, 2], [14, 14, -2], [30, 17, 3]]) { p.poly([[x + a, b], [x + a + 26, b + d], [x + a + 24, b + d + 5], [x + a - 2, b + 5]], (i, j) => p.shade(i, j, paper, 0.72 - (j - b) / 14)); p.rect(x + a + 4, b + 2, 14, 1, paper[2]); } };
  const cup = (p, x) => { p.gradient(x, 9, 13, 12, paper, (u) => 0.8 - Math.abs(u - 0.3) * 0.7); p.disc(x + 6.5, 9, 6.5, 2, paper[5]); p.disc(x + 6.5, 9.3, 5, 1.3, wood[1]); p.rect(x + 13, 11, 3, 1, paper[4]); p.rect(x + 15, 12, 1, 4, paper[4]); p.rect(x + 13, 16, 3, 1, paper[3]); };
  const box = (p, x) => { p.gradient(x, 8, 44, 14, cloth, (u, q) => 0.6 - u * 0.25 - q * 0.2); p.rect(x - 2, 5, 48, 4, cloth[4]); p.rect(x - 2, 9, 48, 1, cloth[0]); text(p, 'OPEN', x + 6, 12, black[0]); };
  const hat = (p, x) => { p.disc(x + 18, 18, 18, 3.4, iron[2]); p.disc(x + 18, 17, 17, 2.6, iron[3]); p.poly([[x + 8, 17], [x + 10, 5], [x + 17, 7], [x + 26, 4], [x + 28, 17]], (i, j) => p.shade(i, j, iron, 0.62 - (i - x) / 60)); p.rect(x + 8, 14, 20, 3, black[0]); };
  const gear = nearBy([[70, pile], [210, cup], [330, box], [500, hat], [640, pile], [800, cup], [880, box]]);
  return {
    name: 'MISSING PERSONS', wind: 0.05, colors: s.colors, lamps: [...glow, ...glass, ...seen], crowdPalette: CROWD_PALETTES[2],
    hours: [
      { all: [0.62, 0.7, 0.92, 0.14], set: [[sky, '#02040a', '#060e20', '#0c1c38', '#183458', '#305478', '#587898'], [moon, '#90a8b8', '#6880a0']] }, // most of the lamps are out
      { all: [1.14, 0.84, 0.76, 0.06], set: [[sky, '#140810', '#341420', '#682428', '#b04830', '#e88848', '#f8c880'], [moon, '#f8d0a0', '#d88868'], [pane, '#f0a868', '#b06040'], [beam, '#1c0e0c', '#4c2418', '#8c4828', '#d08048']] }, // daybreak, and nobody has come home
    ],
    animate(pal, t) {
      const n = t % 1100, here = n < 420 ? 0 : Math.min(1, (n - 420) / 70, (1100 - n) / 70); // he comes, he waits, he goes
      seen.forEach((c, i) => { pal[c] = blend(s.colors[glass[i] - STAGE_BASE], '#1c0c08', here * 0.8); });
      const k = t % 523, low = k < 5 || (k > 11 && k < 15) ? 0.35 : 0;
      for (const c of glow) pal[c] = blend(s.colors[c - STAGE_BASE], '#604020', low);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.55;
      v.layer(wall, wx, 0);
      for (let i = 0; i < 46; i++) { // rain outside, and drops that run down the glass
        const slow = i % 5 === 0, q = slow ? 0.35 + (i % 3) * 0.12 : 4.4 + (i % 4) * 0.7, y = (i * 53 + t * q) % 132, x = PANE.x - 55 + ((i * 41 + (slow ? Math.sin(y * 0.09 + i) * 2 : -y * 0.16)) % 110 + 110) % 110;
        for (let k = 0; k < (slow ? 3 : 6); k++) if (inPane(x - k * (slow ? 0 : -0.16), y - k, -1) && Math.abs(((x - PANE.x + 14) % 28 + 28) % 28 - 14) < 13) v.plot(Math.round(x + (slow ? 0 : k * 0.16) - wx), Math.round(y - k), pane[slow && !k ? 0 : 1]);
      }
      watchers(v, crowd, cam, t, excited, 180);
      v.layer(front, cam * 0.8, 100);
      v.layer(hung, cam * 0.7, 0);
      drawFloor(v, cam, floor.px);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 12, colors: [paper[5], brass[4], paper[3]], vx: 0.1, vy: 0.07, size: 1, sway: 10 }); // dust in the light
    },
  };
}
