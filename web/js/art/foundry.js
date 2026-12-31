// The foundry where Magnus Hale made the gates of the Midnight House, and still pours iron at night. The
// candles are for the people who went in through them.
import { blend } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, FACTOR, nearBy, watchers, wide } from './scene.js';

export function foundry() {
  const s = new Swatch(), R = rng(31);
  const brick = s.ramp(8, '#0c0810', '#1c0e18', '#301820', '#482428', '#643430', '#884c38', '#b07048');
  const night = s.ramp(6, '#080820', '#101840', '#203068', '#405898', '#80a0c8'), moon = s.add('#e8f0f8', '#b8c8e0');
  const wood = s.ramp(6, '#100808', '#241410', '#402418', '#603820', '#885430', '#b88048');
  const copper = s.ramp(7, '#08080c', '#181418', '#302428', '#543c38', '#886050', '#c89878'), iron = s.ramp(4, '#0c0c14', '#202430', '#404858', '#707888');
  const wax = s.ramp(5, '#604838', '#a08058', '#d8b880', '#f0e0b0', '#f8f8e0');
  const flame = s.add('#f8f8c0', '#f8d050', '#f09020', '#c04810'), halo = s.add('#a85c30', '#804028', '#602c24', '#482020');
  const fire = s.add('#f8f090', '#f8c030', '#f07818', '#c83810', '#801818', '#c83810', '#f07818', '#f8c030');
  const heat = s.ramp(7, '#100608', '#38100c', '#782010', '#c04c10', '#f09028', '#f8d878');
  const tile = s.ramp(9, '#100a10', '#20141a', '#342028', '#4c3034', '#684440', '#8c6050', '#b88868', '#e0b888');
  const steam = s.add('#584048', '#705858');
  s.air = [...night, ...moon];

  const wall = new Paint(wide(0.55), 180);
  for (let y = 0; y < 180; y++) for (let x = 0; x < wall.w; x++) {
    const r = Math.floor(y / 7), bx = x + (r % 2) * 9, joint = y % 7 === 6 || bx % 18 === 17;
    wall.shade(x, y, brick, joint ? 0.1 : 0.3 + ((Math.floor(bx / 18) * 13 + r * 7) % 9) * 0.022 + (y % 7 === 0 ? 0.09 : 0) - Math.abs(y - 95) / 420);
  }
  // Tall arched windows on the night.
  for (const cx of [96, 322, 548]) {
    const inside = (x, y, m) => (y >= 58 ? Math.abs(x - cx) < 30 + m && y < 118 + m : (x - cx) ** 2 + (y - 58) ** 2 < (30 + m) ** 2);
    for (let y = 18; y < 126; y++) for (let x = cx - 40; x < cx + 40; x++) {
      if (inside(x, y, 0)) wall.shade(x, y, night, 0.15 + (y - 26) / 130);
      else if (inside(x, y, 6)) wall.shade(x, y, brick, 0.62 + ((Math.floor(Math.atan2(y - 58, x - cx) * 7) + (y >> 3)) % 2) * 0.12);
    }
    for (let i = 0; i < 26; i++) { const x = cx - 28 + R() * 56, y = 34 + R() * 60; if (inside(x, y, -3)) wall.set(x, y, night[4]); }
    if (cx === 322) { wall.disc(332, 56, 11, 11, moon[0]); wall.disc(328, 53, 2.4, 2, moon[1]); wall.disc(336, 60, 3, 2.4, moon[1]); wall.disc(333, 50, 1.6, 1.4, moon[1]); }
    for (let x = cx - 28; x < cx + 28; x++) for (let y = 104 - ((x * 7) % 13 < 6 ? 8 : 0) - ((x >> 3) % 3) * 4; y < 118; y++) if (inside(x, y, 0)) wall.set(x, y, night[0]); // roofs
    for (const x of [cx - 11, cx + 10]) wall.rect(x, 30, 2, 88, wood[1]);
    for (const y of [54, 80, 103]) for (let x = cx - 30; x < cx + 30; x++) if (inside(x, y, 0)) { wall.set(x, y, wood[1]); wall.set(x, y + 1, wood[0]); }
    wall.box(cx - 38, 118, 76, 6, [brick[1], brick[5], brick[7]]);
  }
  const lights = []; // x, y on the wall layer
  const candle = (p, x, y, h, lit, list) => {
    p.rect(x, y - h, 4, h, wax[2]); p.rect(x + 2, y - h, 1, h, wax[3]); p.rect(x, y - h, 1, h, wax[1]); p.set(x + ((x * 7) % 4), y - h + 3, wax[4]); p.set(x - 1, y - h + 2 + (x % 3), wax[1]); p.set(x + 1, y - h - 1, wood[0]);
    if (lit) list.push([x + 1, y - h - 2]);
  };
  const glow = (p, x, y, r) => p.disc(x, y, r, r * 0.9, (a, b, u, v) => { const d = Math.sqrt(u * u + v * v), c = p.get(a, b); if (c >= brick[0] && c <= brick[7]) { const k = Math.floor(d * 4); if (((a + b) & 1) || k < 2) p.set(a, b, halo[k]); } });
  // Candles at both ends of the hall and on the sills.
  for (const [x0, w, y] of [[8, 46, 70], [8, 46, 104], [594, 26, 70], [594, 26, 104], [58, 76, 118], [284, 76, 118], [510, 76, 118]]) {
    const list = [];
    for (let x = x0 + 5; x < x0 + w - 6; x += 9 + Math.floor(R() * 6)) candle(wall, x, y, (y === 118 ? 5 : 7) + Math.floor(R() * (y === 118 ? 8 : 13)), R() < 0.7, list);
    for (const [a, b] of list) glow(wall, a, b, 13);
    lights.push(...list);
    if (y < 118) { wall.box(x0, y, w, 5, [wood[0], wood[3], wood[5]]); for (let x = x0 + 8; x < x0 + w; x += 38) wall.poly([[x, y + 5], [x + 6, y + 5], [x, y + 13]], wood[1]); }
  }
  // Between the windows, the two furnaces. Before each stands a pair of gates like the ones on the hill:
  // spears, a rail above and below, and the crescent of the house in the middle.
  for (const cx of [209, 435]) {
    const open = (x, y, m) => Math.abs(x - cx) < 48 + m && y < 150 && (y > 78 || ((x - cx) / (48 + m)) ** 2 + ((78 - y) / (36 + m)) ** 2 < 1);
    for (let y = 30; y < 150; y++) for (let x = cx - 58; x < cx + 58; x++) if (open(x, y, 0)) wall.shade(x, y, heat, 0.94 - Math.hypot((x - cx) / 62, (y - 126) / 92) * 0.95 + Math.sin(x * 0.3 + y * 0.12) * 0.03); else if (open(x, y, 8)) { const a = Math.atan2(78 - y, x - cx), k = y > 78 ? y % 9 === 0 : (((a * 9) % 1) + 1) % 1 < 0.13; wall.shade(x, y, brick, k ? 0.1 : open(x, y, 1.5) ? 0.95 : 0.62); }
    const top = (x) => 66 - Math.sqrt(Math.max(0, 1 - ((x - cx) / 50) ** 2)) * 14;
    for (let x = cx - 44; x <= cx + 44; x += 8) { const h = top(x); wall.rect(x - 1, h, 3, 150 - h, iron[0]); wall.rect(x + 1, h + 2, 1, 148 - h, heat[3]); wall.poly([[x - 2.6, h], [x + 0.5, h - 8], [x + 3.6, h]], iron[0]); wall.rect(x - 3, h, 7, 2, iron[0]); }
    for (const y of [86, 92, 120]) { wall.rect(cx - 48, y, 96, 3, iron[0]); wall.rect(cx - 48, y + 3, 96, 1, heat[2]); }
    for (let k = 0; k < 11; k++) for (let q = 0; q < 24; q++) wall.set(cx - 40 + k * 8 + Math.cos(q * 0.262) * 2.6, 90.6 + Math.sin(q * 0.262) * 2, iron[0]); // rings between the rails
    for (const d of [-1, 1]) for (const [y, n] of [[106, 1], [134, -1]]) for (let q = 0; q < 90; q++) { const a = q * 0.09, w = 1.5 + q * 0.105; for (const e of [0, 1]) wall.set(cx + d * (25 + Math.cos(a) * w) + e, y + n * Math.sin(a) * w * 0.9, iron[0]); } // scrolls
    wall.disc(cx + 0.5, 74, 13, 13, iron[0]); wall.disc(cx + 0.5, 74, 11, 11, (x, y) => wall.set(x, y, Math.hypot(x - cx - 5, y - 71) < 9.6 ? iron[0] : heat[5]));
    wall.rect(cx - 1, 87, 3, 63, iron[0]); wall.rect(cx - 6, 104, 12, 10, iron[0]); wall.rect(cx - 5, 105, 10, 1, heat[4]); wall.rect(cx - 1, 107, 2, 4, heat[5]); // locked
  }
  for (const [x, y] of lights) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const c = wall.get(x + i, y + j); if (c >= halo[0] && c <= halo[3]) wall.set(x + i, y + j, halo[0]); }

  // Bars and hooks hang from the beams and sway.
  const rack = new Paint(76, 64);
  rack.line(12, 0, 12, 24, iron[2]); rack.line(63, 0, 63, 24, iron[2]); rack.box(2, 24, 72, 5, [wood[0], wood[4], wood[5]]);
  for (let i = 0; i < 9; i++) { const x = 6 + i * 7.5, h = 20 + (i * 5) % 14; for (let y = 29; y < 33 + h; y++) rack.set(x + 1 + (y % 4 < 2 ? 0 : 1), y, iron[y % 4 < 2 ? 3 : 2]); if (i % 3 === 1) { rack.line(x + 1, 33 + h, x + 4, 36 + h, iron[3]); rack.line(x + 4, 36 + h, x + 1, 39 + h, iron[2]); rack.line(x + 1, 39 + h, x - 2, 37 + h, iron[3]); } else { rack.rect(x - 1, 33 + h, 5, 9, iron[2]); rack.rect(x - 1, 33 + h, 1, 9, iron[3]); } }
  // Candlelight and fire against the night: warm where they reach, near darkness elsewhere.
  const gloom = '#0c0824', burning = [...flame, ...fire, ...heat, ...halo, ...moon, ...night];
  relight(wall, s, { ambient: 0.27, shade: gloom, keep: burning, lights: [...lights.map(([x, y]) => [x, y + 2, 36, 34, 0.42, '#f88020']), ...[96, 322, 548].map((x) => [x, 60, 52, 84, 0.5, '#4068d0']), ...[209, 435].map((x) => [x, 100, 92, 84, 0.75, '#f87018'])] });
  const beam = new Paint(wide(0.7), 26);
  beam.gradient(0, 0, beam.w, 22, wood, (u, v, x, y) => 0.5 - v * 0.35 + ((x * 3 + y * 11) % 17 === 0 ? 0.15 : 0) + (y === 21 ? -0.3 : 0)); beam.rect(0, 20, beam.w, 1, wood[4]);
  for (let x = 30; x < beam.w; x += 150) { beam.rect(x, 0, 10, 26, iron[1]); beam.rect(x, 0, 2, 26, iron[2]); for (const y of [4, 12, 20]) beam.rect(x + 4, y, 2, 2, iron[3]); }

  // Crucibles on their hearths, with benches of cold ingots.
  const front = new Paint(wide(0.8), 84); // y 100..184
  const vats = [60, 338, 616];
  for (const x of vats) {
    front.box(x - 8, 58, 92, 22, [brick[1], brick[4], brick[6]]); for (let j = 58; j < 80; j += 7) front.rect(x - 8, j, 92, 1, brick[2]);
    for (let y = 60; y < 78; y++) for (let i = 0; i < 44; i++) { const h = 9 + 7 * Math.abs(Math.sin(i * 0.7)) + ((i * 5) % 4); front.set(x + 16 + i, y, 78 - y < h ? fire[Math.min(7, Math.floor(((78 - y) / h) * 5) + (i % 2))] : brick[0]); }
    front.poly([[x - 2, 22], [x + 78, 22], [x + 72, 54], [x + 60, 60], [x + 16, 60], [x + 4, 54]], (a, b) => front.shade(a, b, copper, 1 - Math.abs((a - x) / 76 - 0.66) * 1.35 - (b - 22) / 110));
    front.rect(x - 5, 18, 86, 5, copper[4]); front.rect(x - 5, 18, 86, 1, copper[6]); front.rect(x - 5, 22, 86, 1, copper[1]);
    front.disc(x + 38, 18, 40, 4, (a, b, u, v) => front.set(a, b, fire[Math.floor(Math.abs(u) * 2.4 + Math.abs(v) * 1.2 + ((a * 7) % 5) * 0.12)])); for (const [r, h] of [[12, 16], [30, 24], [58, 12]]) front.gradient(x + r, 21, 3, h, fire.slice(0, 4), (u, v) => v);
    for (const r of [8, 66]) front.disc(x + r, 34, 2.5, 2.5, copper[5]);
  }
  for (const x of [176, 454]) {
    front.box(x, 40, 108, 6, [wood[1], wood[4], wood[5]]); for (const l of [6, 94]) front.box(x + l, 46, 8, 34, [wood[0], wood[2], wood[4]]); front.rect(x + 10, 66, 86, 3, wood[2]);
    for (let i = 0; i < 5; i++) front.box(x + 8 + i * 15, 30 - (i % 2) * 4, 13, 10 + (i % 2) * 4, [iron[0], iron[2], iron[3]]);
  }

  relight(beam, s, { ambient: 0.42, shade: gloom });
  relight(front, s, { ambient: 0.4, shade: gloom, keep: burning, lights: vats.map((x) => [x + 38, 62, 96, 62, 1.05, '#f87018']) });

  const tex = 1400, floor = new Uint16Array(tex * FACTOR.length);
  {
    const t = new Paint(tex, FACTOR.length);
    // Rows get taller towards the viewer; tiles alternate.
    const rows = [0, 4, 9, 16, 25, 37, 52];
    for (let i = 0; i < FACTOR.length; i++) {
      const r = rows.findIndex((q, k) => i >= q && i < (rows[k + 1] ?? 99));
      for (let x = 0; x < tex; x++) {
        const c = Math.floor((x + (r % 2) * 22) / 44), e = (x + (r % 2) * 22) % 44, odd = (c + r) % 2;
        const pool = Math.max(0, Math.cos(((x - 306) / 278) * 2 * Math.PI)) * 0.16;
        t.shade(x, i, tile, e === 0 || i === rows[r] ? 0.06 : (odd ? 0.3 : 0.46) + i / 330 + pool + (e === 1 || i === rows[r] + 1 ? 0.1 : 0) + ((x * 13 + i * 7) % 29 === 0 ? -0.08 : 0) - (i < 3 ? 0.2 : 0));
      }
    }
    // The windows lie on the tiles in moonlight, and the fires throw their glow across the floor.
    const pane = (x, y, cx) => { const v = (y - 14) / 30, u = (x - cx + v * 34) / (44 + v * 22); return v > 0 && v < 1 && Math.abs(u) < 1 && Math.abs(Math.abs(u) - 0.36) > 0.045 && Math.abs(v - 0.42) > 0.05 ? 0.36 : 0; };
    relight(t, s, { ambient: 0.36, shade: gloom, more: (x, y) => pane(x, y, 470) + pane(x, y, 900) + pane(x, y, 200), lights: [[600, -4, 150, 44, 0.85, '#f87020'], [252, -4, 150, 44, 0.85, '#f87020'], [948, -4, 150, 44, 0.85, '#f87020'], ...[455, 885, 185].map((x) => [x, 28, 90, 26, 0.12, '#5080e0'])] });
    floor.set(t.px);
  }
  const crowd = [[140, 15, 'a'], [166, 5, 'b'], [268, 1, 'a'], [294, 2, 'b'], [438, 4, 'a'], [462, 3, 'b'], [566, 15, 'a'], [590, 5, 'b']];

  // Between the camera and the fight: candles, iron, and tools.
  const candles = (p, x) => { for (const [a, h] of [[0, 9], [7, 14], [15, 7], [22, 12], [30, 5]]) { p.gradient(x + a, 21 - h, 6, h + 1, wax, (u, q) => 0.8 - Math.abs(u - 0.65) - q * 0.3); p.set(x + a + 3, 20 - h, wood[0]); } p.rect(x - 3, 19, 42, 3, copper[2]); p.rect(x - 3, 19, 42, 1, copper[4]); };
  const ladle = (p, x) => { p.disc(x + 9, 14, 9, 8, (a, b, u, q) => p.shade(a, b, copper, 0.6 - q * 0.4 + u * 0.2)); p.disc(x + 9, 10, 7, 3, copper[0]); p.line(x + 16, 12, x + 52, 6, iron[2]); p.line(x + 16, 13, x + 52, 7, iron[1]); };
  const ingots = (p, x) => { for (const [a, b] of [[0, 14], [20, 14], [40, 14], [10, 6], [30, 6]]) { p.poly([[x + a + 3, b], [x + a + 16, b], [x + a + 19, b + 8], [x + a, b + 8]], iron[2]); p.rect(x + a + 3, b, 13, 2, iron[3]); p.rect(x + a, b + 7, 19, 1, iron[0]); } };
  const gear = nearBy([[40, ingots], [236, candles], [420, ladle], [590, ingots], [716, candles], [880, ingots]]);
  return {
    name: 'HALE FOUNDRY', wind: 0.05, colors: s.colors, lamps: [...flame, ...fire, ...heat], crowdPalette: CROWD_PALETTES[1],
    hours: [
      { all: [1.12, 0.72, 0.62, 0.05], set: [[night, '#100410', '#301020', '#601828', '#a03828', '#e07038'], [moon, '#f0a860', '#d07040']] }, // the furnace at full heat under a red evening
      { all: [0.7, 0.8, 1.02, 0.25], set: [[night, '#040810', '#0c1828', '#1c3448', '#406478', '#90b0b8'], [moon, '#d8e8e8', '#a0b8c0']] }, // the coldest hour, before it is light
    ],
    animate(pal, t) {
      const f = fire[0] - STAGE_BASE;
      for (let i = 0; i < 8; i++) pal[fire[i]] = s.colors[f + ((i + 8 - ((t >> 2) & 7)) & 7)];
      // The whole room breathes with the candles, very slightly.
      const k = [0, 0.12, 0.05, 0.2, 0.08, 0, 0.16, 0.04][(t >> 2) & 7];
      const draught = Math.sin(t * 0.06) * 0.5 + 0.5; for (const h of heat.slice(2)) pal[h] = blend(s.colors[h - STAGE_BASE], '#601808', draught * 0.22);
      for (const h of halo) pal[h] = blend(s.colors[h - STAGE_BASE], '#301018', k);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.55;
      v.layer(wall, wx, 0);
      for (const [x, y] of lights) flameAt(v, x - wx, y, t + x * 13, flame);
      for (const x of [54, 296, 560]) v.layer(rack, -(x - cam * 0.62 + Math.round(Math.sin(t * 0.022 + x) * 2)), 14);
      v.layer(beam, cam * 0.7, 0);
      watchers(v, crowd, cam, t, excited, 180);
      v.layer(front, cam * 0.8, 100);
      for (const x of vats) for (let i = 0; i < 9; i++) { // steam
        const a = (t * 0.45 + i * 13) % 60, px = x + 14 + ((i * 29) % 52) + Math.sin(a * 0.12 + i) * 4 - cam * 0.8;
        v.mesh(px, 116 - a, 3 + a * 0.1, 3, steam[a > 30 ? 0 : 1]);
      }
      drawFloor(v, cam, floor, tex);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 16, colors: [flame[1], flame[2], flame[3]], vx: 0.12, vy: -0.5, size: 1, sway: 9 });
    },
  };
}

function flameAt(v, x, y, t, c) {
  x = Math.round(x);
  const f = Math.floor(t / 7) % 4, lean = [0, 1, 0, -1][f], tall = [4, 5, 4, 3][f];
  v.plot(x, y, c[1]); v.plot(x + 1, y, c[2]); v.plot(x, y - 1, c[0]); v.plot(x + 1, y - 1, c[1]);
  for (let i = 2; i < tall; i++) v.plot(x + (i > 2 ? lean : 0), y - i, c[i > 3 ? 3 : 1]);
}
