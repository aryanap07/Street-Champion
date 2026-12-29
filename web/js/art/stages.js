// The two arenas. Each builds its layers once and draws them with parallax; the floor is drawn
// line by line at a different scroll speed per scanline, and water, fire and glow are palette
// animation. The arena is 800 pixels wide, the camera shows 384 of them.
import { W, H, blend } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { bystander, CROWD_PALETTES } from './crowd.js';

export const GROUND = 200;     // screen line of the fighters' feet
const FLOOR_TOP = 172;
const ARENA = 800, RANGE = ARENA - W;
const wide = (f) => Math.ceil(W + RANGE * f) + 8;

// floor precomputes the scroll factor of each line. 1 is the fighters' own plane.
const FACTOR = Array.from({ length: H - FLOOR_TOP }, (_, i) => 0.8 + ((i + FLOOR_TOP - FLOOR_TOP) / (GROUND - FLOOR_TOP)) * 0.2);

function drawFloor(v, cam, texture, width) {
  const mid = cam + W / 2;
  for (let i = 0; i < FACTOR.length; i++) {
    const y = FLOOR_TOP + i, row = i * width, step = 1 / FACTOR[i];
    let u = mid - (W / 2) * step + 200; // 200: margin so that u stays positive
    for (let x = 0, o = y * W; x < W; x++, u += step) v.px[o + x] = texture[row + ((u | 0) % width)];
  }
}

function harbour() {
  const s = new Swatch(), R = rng(7);
  const sky = s.ramp(16, '#100828', '#281048', '#602060', '#a83860', '#e86848', '#f8b060', '#f8e098');
  const sun = s.add('#f8c860', '#f8e8a0', '#f8f8d8'), cloud = s.ramp(4, '#381850', '#803060', '#d05858', '#f8a868');
  const far = s.ramp(4, '#301848', '#482458', '#783868', '#b05868');
  const sea = s.ramp(8, '#101038', '#182058', '#303878', '#584080', '#a05078', '#e88060');
  const glint = s.add('#f8d080', '#f8a060', '#e87858', '#c05868', '#904878', '#c05868', '#e87858', '#f8a060');
  const wood = s.ramp(6, '#180c18', '#301820', '#50282c', '#784438', '#a86848', '#d89860');
  const stone = s.ramp(6, '#181428', '#282440', '#40385c', '#605078', '#887090', '#b898a0');
  const sail = s.ramp(5, '#40283c', '#704850', '#a87060', '#d8a078', '#f8d8a0');
  const red = s.ramp(4, '#380c20', '#781828', '#b83030', '#e86848'), paint = s.ramp(3, '#907888', '#d0b8a8', '#f8f0d8');
  const rope = s.ramp(3, '#483020', '#907048', '#d8b878'), iron = s.ramp(4, '#101020', '#282c48', '#485070', '#8088a0');
  const lamp = s.add('#f8f0a0', '#f8c850', '#c87830');
  const deck = s.ramp(8, '#1c1018', '#341c20', '#502c28', '#704034', '#905840', '#b07850', '#d09c68');

  const back = new Paint(wide(0.06), 124);
  back.gradient(0, 0, back.w, 124, sky, (u, v) => v ** 1.15);
  back.disc(238, 113, 27, 27, (x, y, u, v) => { if (!(y > 100 && y % 5 === 0) && !(y > 109 && y % 5 === 1)) back.set(x, y, sun[v < -0.45 ? 2 : v < 0.1 ? 1 : 0]); });
  for (let i = 0; i < 26; i++) { // long flat clouds, lit from below
    const y = 14 + R() * 86, x = R() * back.w, len = 26 + R() * 90, h = 2 + R() * 4 * (1 - y / 130);
    for (let j = 0; j < h; j++) {
      const a = x - len * 0.5 + Math.abs(j - h * 0.6) * (5 + R() * 5), b = x + len * 0.5 - Math.abs(j - h * 0.6) * (5 + R() * 7);
      for (let q = a; q < b; q++) back.set(q, y + j, cloud[Math.min(3, Math.floor((j / h) * 2 + y / 60))]);
    }
  }

  const land = new Paint(wide(0.18), 60); // headland, town and light
  for (let x = 0; x < land.w; x++) {
    const hill = 40 - 22 * Math.exp(-(((x - 60) / 70) ** 2)) - 14 * Math.exp(-(((x - 390) / 60) ** 2)) + Math.sin(x * 0.11) * 1.5 + Math.sin(x * 0.31);
    for (let y = Math.floor(hill); y < 48; y++) land.shade(x, y, far, 0.2 + (y - hill) / 60 + (y - hill < 2 ? 0.3 : 0));
  }
  for (let i = 0; i < 24; i++) { const x = 250 + i * 7 + (i % 3) * 2, h = 6 + ((i * 7) % 9); land.rect(x, 46 - h, 6, h + 2, far[i % 2]); land.poly([[x - 1, 46 - h], [x + 3, 41 - h], [x + 7, 46 - h]], far[0]); if (i % 3) land.set(x + 2, 49 - h, lamp[1]); }
  land.poly([[64, 20], [68, 0], [74, 0], [78, 20]], far[2]); land.rect(66, 6, 10, 4, far[0]); land.rect(67, -1, 8, 3, far[0]); land.rect(69, 1, 4, 3, lamp[0]);

  const sean = new Paint(W, 64);
  sean.gradient(0, 0, W, 64, sea.slice().reverse(), (u, v) => v ** 0.7);
  for (let i = 0; i < 520; i++) { const y = Math.floor(R() ** 1.3 * 62), x = R() * W, w = 3 + (y / 62) * 16 * R(); sean.rect(x, y, w, 1, sea[Math.max(0, 6 - Math.floor(y / 9) - (i % 2) * 2)]); }
  for (let y = 0; y < 60; y++) for (let k = 0; k < 4; k++) { const w = 8 + y * 0.7, x = 232 + (R() - 0.5) * w * 2; sean.rect(x, y, 2 + R() * 7, 1, glint[(y + k * 3) % 8]); }

  // A sailing barge, drawn on its own so that it can ride the swell.
  const barge = new Paint(250, 150);
  barge.poly([[8, 112], [30, 128], [44, 146], [206, 146], [226, 128], [246, 106], [222, 114], [30, 116]], (x, y) => barge.shade(x, y, wood, 0.75 - (y - 108) / 50 + ((y - 108) % 6 === 0 ? -0.25 : 0)));
  barge.rect(32, 116, 192, 2, paint[1]); barge.rect(34, 132, 182, 1, red[2]);
  barge.poly([[150, 114], [150, 100], [196, 100], [200, 114]], (x, y) => barge.shade(x, y, wood, 0.55)); barge.rect(148, 98, 52, 3, wood[4]);
  for (const x of [158, 172, 186]) { barge.rect(x, 104, 6, 6, wood[0]); barge.rect(x + 1, 105, 4, 4, lamp[1]); }
  for (const [x, h] of [[84, 106], [204, 66]]) { barge.column(x, 116 - h, 4, h, wood); barge.set(x + 1, 115 - h, paint[2]); }
  barge.poly([[88, 22], [150, 62], [142, 72], [90, 84]], (x, y) => barge.shade(x, y, sail, 0.85 - (y - 22) / 90 - (Math.sin((x + y) * 0.5) > 0.6 ? 0.2 : 0)));
  barge.poly([[88, 86], [140, 76], [148, 84], [90, 100]], (x, y) => barge.shade(x, y, sail, 0.5 - (y % 5 === 0 ? 0.25 : 0)));
  for (const [a, b, c, d] of [[86, 11, 14, 112], [86, 11, 204, 58], [206, 51, 244, 107], [86, 30, 40, 114], [86, 14, 122, 114]]) barge.line(a, b, c, d, wood[0]);
  barge.poly([[86, 10], [106, 14], [86, 19]], red[2]);

  const quay = new Paint(wide(0.72), 150); // y 40..190 on screen
  const qy = (y) => y - 40;
  // Tide gauge: the harbour's own sounding pole.
  for (const gx of [92, 560]) {
    quay.rect(gx, qy(56), 14, 98, paint[1]); quay.rect(gx, qy(56), 2, 98, paint[2]); quay.rect(gx + 12, qy(56), 2, 98, paint[0]);
    for (let i = 0; i < 12; i++) { quay.rect(gx + 2, qy(60 + i * 8), i % 2 ? 5 : 9, 4, red[i % 2 ? 2 : 1]); }
    quay.rect(gx - 3, qy(52), 20, 4, wood[3]); quay.rect(gx - 3, qy(52), 20, 1, wood[5]);
  }
  // Crane.
  quay.column(300, qy(48), 8, 110, wood); quay.poly([[304, qy(54)], [402, qy(44)], [402, qy(48)], [306, qy(62)]], (x, y) => quay.shade(x, y, wood, 0.6));
  quay.line(306, qy(90), 372, qy(50), wood[1]); quay.line(307, qy(90), 373, qy(50), wood[4]);
  quay.line(396, qy(48), 396, qy(86), rope[1]); quay.rect(392, qy(86), 9, 5, iron[2]); quay.line(396, qy(91), 393, qy(96), iron[3]); quay.line(396, qy(91), 400, qy(96), iron[1]);
  // Quay wall of cut stone.
  for (let y = 152; y < 180; y++) for (let x = 0; x < quay.w; x++) {
    const r = Math.floor((y - 152) / 9), bx = x + (r % 2) * 13, joint = (y - 152) % 9 === 8 || bx % 26 === 25;
    quay.shade(x, qy(y), stone, joint ? 0.08 : 0.42 - (y - 152) / 90 + ((Math.floor(bx / 26) * 7 + r * 5) % 5) * 0.05 + ((y - 152) % 9 === 0 || bx % 26 === 0 ? 0.16 : 0));
  }
  quay.rect(0, qy(149), quay.w, 3, stone[4]); quay.rect(0, qy(149), quay.w, 1, stone[5]); quay.rect(0, qy(152), quay.w, 1, stone[0]);
  // Lamps, bollards and rope between them.
  for (let x = 40; x < quay.w; x += 130) {
    quay.column(x, qy(92), 3, 58, iron); quay.rect(x - 4, qy(80), 11, 12, iron[0]); quay.rect(x - 3, qy(82), 9, 8, lamp[1]); quay.rect(x - 1, qy(83), 5, 6, lamp[0]); quay.poly([[x - 6, qy(80)], [x + 1, qy(74)], [x + 9, qy(80)]], iron[1]);
    quay.column(x + 58, qy(138), 10, 12, iron); quay.rect(x + 56, qy(136), 14, 3, iron[3]);
    let last = null;
    for (let i = 0; i <= 60; i++) { const px = x + 1 + i, py = 128 + Math.sin((i / 60) * Math.PI) * 14 + i * 0.12; if (last) quay.line(last[0], qy(last[1]), px, qy(py), rope[i % 3 ? 1 : 2]); last = [px, py]; }
  }

  // Cargo in front of the wall hides the crowd's feet.
  const cargo = new Paint(wide(0.8), 60); // y 126..186
  const crate = (x, y, w, h) => { cargo.box(x, y, w, h, [wood[1], wood[3], wood[5]]); for (let j = y + 5; j < y + h - 2; j += 5) cargo.rect(x + 1, j, w - 2, 1, wood[1]); cargo.rect(x + 3, y + 1, 3, h - 2, wood[4]); cargo.rect(x + w - 6, y + 1, 3, h - 2, wood[2]); };
  const barrel = (x, y) => { cargo.gradient(x, y, 20, 28, wood, (u) => 0.95 - Math.abs(u - 0.62) * 1.5); for (const j of [3, 13, 23]) cargo.gradient(x, y + j, 20, 2, iron, (u) => 1 - Math.abs(u - 0.6) * 1.6); cargo.rect(x + 1, y, 18, 1, wood[5]); };
  for (const [x, w, h] of [[10, 34, 26], [46, 26, 20], [230, 40, 28], [272, 26, 18], [470, 30, 24], [640, 40, 28], [600, 36, 20]]) crate(x, 52 - h, w, h);
  crate(18, 8, 28, 19);
  for (const x of [140, 162, 380, 402, 540, 562]) barrel(x, 25);
  for (let i = 0; i < 220; i++) { const x = 306 + R() * 56, y = 52 - Math.abs(Math.sin(((x - 306) / 56) * Math.PI)) * 16 * R(); cargo.line(x, y, x + 4, y + 2, rope[i % 3]); }

  const tex = 1400, floor = new Uint16Array(tex * FACTOR.length);
  { // Deck planks run away from the viewer.
    const t = new Paint(tex, FACTOR.length);
    for (let i = 0; i < FACTOR.length; i++) for (let x = 0; x < tex; x++) {
      const p = Math.floor(x / 28), e = x % 28, joint = (i + p * 17) % 46 === 0;
      const grain = ((x * 7 + p * 31) % 11 === 0 && (i * 3 + x) % 7 < 4) ? -0.1 : 0;
      t.shade(x, i, deck, e === 0 || joint ? 0 : 0.34 + (i / 52) * 0.3 + ((p * 5) % 7) * 0.035 + (e === 1 ? 0.18 : 0) + grain - (i < 3 ? 0.3 : 0));
      if (i > 5 && (e === 5 || e === 23) && (i + p * 17) % 46 === 3) t.set(x, i, iron[2]);
    }
    floor.set(t.px);
  }

  const crowd = [[196, 0, 'a'], [214, 2, 'b'], [118, 3, 'a'], [345, 1, 'b'], [430, 4, 'a'], [452, 0, 'b'], [520, 2, 'a'], [585, 5, 'b'], [70, 5, 'a']];
  return {
    name: 'SURVEY QUAY', colors: s.colors, crowdPalette: CROWD_PALETTES[0],
    animate(pal, t) {
      // Eight glint entries rotate; the sea's light bands swap slowly.
      const g = glint[0] - STAGE_BASE;
      for (let i = 0; i < 8; i++) pal[glint[i]] = s.colors[g + ((i + (t >> 3)) & 7)];
      const l = (t >> 2) % 11;
      pal[lamp[0]] = l === 3 ? s.colors[lamp[1] - STAGE_BASE] : s.colors[lamp[0] - STAGE_BASE];
    },
    draw(v, cam, t, excited) {
      v.layer(back, cam * 0.06, 0);
      v.layer(land, cam * 0.18, 70);
      for (let y = 0; y < 56; y++) { // the sea sways line by line
        const sx = Math.round(Math.sin(t * 0.03 + y * 0.45) * (y * 0.07) + cam * (0.18 + y * 0.004)), o = (112 + y) * W;
        for (let x = 0; x < W; x++) v.px[o + x] = sean.px[y * W + ((((x + sx) % W) + W) % W)];
      }
      v.layer(barge, -(118 - cam * 0.4), 24 + Math.round(Math.sin(t * 0.028) * 1.6));
      v.layer(quay, cam * 0.72, 40);
      for (const [x, who, f] of crowd) v.sprite(bystander(who, crowdFrame(t, x, f, excited)), x - cam * 0.76, 178, 10);
      v.layer(cargo, cam * 0.8, 128);
      drawFloor(v, cam, floor, tex);
      drawGulls(v, t, cam, paint[2], iron[2]);
    },
  };
}

function crowdFrame(t, x, f, excited) {
  const beat = excited ? 9 : 26;
  return Math.floor((t + x * 7) / beat) % 2 ^ (f === 'a' ? 0 : 1) ? (excited ? 2 : 1) : (excited ? 1 : 0);
}

function drawGulls(v, t, cam, light, dark) {
  for (const [p, y, sp] of [[0, 34, 0.35], [190, 52, 0.28], [330, 26, 0.42]]) {
    const x = Math.floor(((p + t * sp - cam * 0.1) % 460 + 460) % 460) - 30, up = Math.floor(t / 10 + p) % 4, w = [2, 0, -2, 0][up];
    for (const s of [-1, 1]) for (let i = 1; i < 6; i++) v.plot(x + i * s, y - Math.round((i < 3 ? i : 5 - i * 0.5) * w * 0.5), i > 4 ? dark : light);
    v.plot(x, y, light); v.plot(x, y + 1, dark);
  }
}

function chandlery() {
  const s = new Swatch(), R = rng(31);
  const brick = s.ramp(8, '#0c0810', '#1c0e18', '#301820', '#482428', '#643430', '#884c38', '#b07048');
  const night = s.ramp(6, '#080820', '#101840', '#203068', '#405898', '#80a0c8'), moon = s.add('#e8f0f8', '#b8c8e0');
  const wood = s.ramp(6, '#100808', '#241410', '#402418', '#603820', '#885430', '#b88048');
  const copper = s.ramp(7, '#200c10', '#481c18', '#803020', '#b85830', '#e09048', '#f8d088'), iron = s.ramp(4, '#0c0c14', '#202430', '#404858', '#707888');
  const wax = s.ramp(5, '#604838', '#a08058', '#d8b880', '#f0e0b0', '#f8f8e0');
  const flame = s.add('#f8f8c0', '#f8d050', '#f09020', '#c04810'), halo = s.add('#a85c30', '#804028', '#602c24', '#482020');
  const fire = s.add('#f8f090', '#f8c030', '#f07818', '#c83810', '#801818', '#c83810', '#f07818', '#f8c030');
  const tile = s.ramp(9, '#100a10', '#20141a', '#342028', '#4c3034', '#684440', '#8c6050', '#b88868', '#e0b888');
  const steam = s.add('#584048', '#705858');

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
  // Shelves of candles between the windows.
  for (const [x0, w] of [[8, 46], [142, 134], [368, 134], [594, 26]]) for (const y of [70, 104]) {
    const list = [];
    for (let x = x0 + 5; x < x0 + w - 6; x += 9 + Math.floor(R() * 6)) candle(wall, x, y, 7 + Math.floor(R() * 13), R() < 0.55, list);
    for (const [a, b] of list) glow(wall, a, b, 13);
    lights.push(...list);
    wall.box(x0, y, w, 5, [wood[0], wood[3], wood[5]]); for (let x = x0 + 8; x < x0 + w; x += 38) wall.poly([[x, y + 5], [x + 6, y + 5], [x, y + 13]], wood[1]);
  }
  for (const [x, y] of lights) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const c = wall.get(x + i, y + j); if (c >= halo[0] && c <= halo[3]) wall.set(x + i, y + j, halo[0]); }

  // Dipping racks hang from the beams and sway.
  const rack = new Paint(76, 64);
  rack.line(12, 0, 12, 24, iron[2]); rack.line(63, 0, 63, 24, iron[2]); rack.box(2, 24, 72, 5, [wood[0], wood[4], wood[5]]);
  for (let i = 0; i < 9; i++) { const x = 6 + i * 7.5; rack.line(x + 1, 29, x + 1, 33, wax[1]); const h = 20 + (i % 3) * 3; rack.rect(x, 33, 3, h, wax[2]); rack.rect(x + 1, 33, 1, h, wax[4]); rack.rect(x, 33 + h - 2, 4, 2, wax[1]); }
  const beam = new Paint(wide(0.7), 26);
  beam.gradient(0, 0, beam.w, 22, wood, (u, v, x, y) => 0.5 - v * 0.35 + ((x * 3 + y * 11) % 17 === 0 ? 0.15 : 0) + (y === 21 ? -0.3 : 0)); beam.rect(0, 20, beam.w, 1, wood[4]);
  for (let x = 30; x < beam.w; x += 150) { beam.rect(x, 0, 10, 26, iron[1]); beam.rect(x, 0, 2, 26, iron[2]); for (const y of [4, 12, 20]) beam.rect(x + 4, y, 2, 2, iron[3]); }

  // Copper vats on their hearths, with benches of tallow blocks.
  const front = new Paint(wide(0.8), 84); // y 100..184
  const vats = [60, 338, 616];
  for (const x of vats) {
    front.box(x - 8, 58, 92, 22, [brick[1], brick[4], brick[6]]); for (let j = 58; j < 80; j += 7) front.rect(x - 8, j, 92, 1, brick[2]);
    for (let y = 60; y < 78; y++) for (let i = 0; i < 44; i++) { const h = 9 + 7 * Math.abs(Math.sin(i * 0.7)) + ((i * 5) % 4); front.set(x + 16 + i, y, 78 - y < h ? fire[Math.min(7, Math.floor(((78 - y) / h) * 5) + (i % 2))] : brick[0]); }
    front.poly([[x - 2, 22], [x + 78, 22], [x + 72, 54], [x + 60, 60], [x + 16, 60], [x + 4, 54]], (a, b) => front.shade(a, b, copper, 1 - Math.abs((a - x) / 76 - 0.66) * 1.35 - (b - 22) / 110));
    front.rect(x - 5, 18, 86, 5, copper[4]); front.rect(x - 5, 18, 86, 1, copper[6]); front.rect(x - 5, 22, 86, 1, copper[1]);
    front.disc(x + 38, 18, 40, 4, (a, b, u) => front.shade(a, b, wax, 0.55 + u * 0.3));
    for (const r of [8, 66]) front.disc(x + r, 34, 2.5, 2.5, copper[5]);
  }
  for (const x of [176, 454]) {
    front.box(x, 40, 108, 6, [wood[1], wood[4], wood[5]]); for (const l of [6, 94]) front.box(x + l, 46, 8, 34, [wood[0], wood[2], wood[4]]); front.rect(x + 10, 66, 86, 3, wood[2]);
    for (let i = 0; i < 5; i++) front.box(x + 8 + i * 15, 30 - (i % 2) * 4, 13, 10 + (i % 2) * 4, [wax[0], wax[2], wax[4]]);
  }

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
    floor.set(t.px);
  }
  const crowd = [[150, 1, 'a'], [168, 5, 'b'], [204, 3, 'a'], [262, 0, 'b'], [300, 4, 'a'], [436, 2, 'b'], [470, 5, 'a'], [500, 1, 'b'], [556, 3, 'a']];
  return {
    name: 'TALLOW WORKS', colors: s.colors, crowdPalette: CROWD_PALETTES[1],
    animate(pal, t) {
      const f = fire[0] - STAGE_BASE;
      for (let i = 0; i < 8; i++) pal[fire[i]] = s.colors[f + ((i + 8 - ((t >> 2) & 7)) & 7)];
      // The whole room breathes with the candles, very slightly.
      const k = [0, 0.12, 0.05, 0.2, 0.08, 0, 0.16, 0.04][(t >> 2) & 7];
      for (const h of halo) pal[h] = blend(s.colors[h - STAGE_BASE], '#301018', k);
    },
    draw(v, cam, t, excited) {
      const wx = cam * 0.55;
      v.layer(wall, wx, 0);
      for (const [x, y] of lights) flameAt(v, x - wx, y, t + x * 13, flame);
      for (const x of [20, 232, 448]) v.layer(rack, -(x - cam * 0.62 + Math.round(Math.sin(t * 0.022 + x) * 2)), 14);
      v.layer(beam, cam * 0.7, 0);
      for (const [x, who, f] of crowd) v.sprite(bystander(who, crowdFrame(t, x, f, excited)), x - cam * 0.76, 180, 10);
      v.layer(front, cam * 0.8, 100);
      for (const x of vats) for (let i = 0; i < 9; i++) { // steam
        const a = (t * 0.45 + i * 13) % 60, px = x + 14 + ((i * 29) % 52) + Math.sin(a * 0.12 + i) * 4 - cam * 0.8;
        v.mesh(px, 116 - a, 3 + a * 0.1, 3, steam[a > 30 ? 0 : 1]);
      }
      drawFloor(v, cam, floor, tex);
    },
  };
}

function flameAt(v, x, y, t, c) {
  x = Math.round(x);
  const f = Math.floor(t / 7) % 4, lean = [0, 1, 0, -1][f], tall = [4, 5, 4, 3][f];
  v.plot(x, y, c[1]); v.plot(x + 1, y, c[2]); v.plot(x, y - 1, c[0]); v.plot(x + 1, y - 1, c[1]);
  for (let i = 2; i < tall; i++) v.plot(x + (i > 2 ? lean : 0), y - i, c[i > 3 ? 3 : 1]);
}

const built = [];
export function stage(i) { return (built[i] ??= [harbour, chandlery][i]()); }
export const STAGES = 2;
