// Widow's Quay, where Vera Cross came ashore: a low moon, fog, and no ship tonight. Water and glints are
// palette animation.
import { W } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, FACTOR, nearBy, watchers, wide } from './scene.js';

export function harbour() {
  const s = new Swatch(), R = rng(7);
  const sky = s.ramp(16, '#04080e', '#08141c', '#10262e', '#1e4048', '#3c6464', '#6c8c80', '#a4b49c');
  const sun = s.add('#b8c0a0', '#dce0c4', '#f4f4e0'), cloud = s.ramp(4, '#081018', '#142830', '#284850', '#587874');
  const far = s.ramp(4, '#081418', '#102428', '#1c3a3c', '#345854');
  const sea = s.ramp(8, '#04080c', '#081418', '#0e2428', '#18383a', '#2c5450', '#5c8074');
  const glint = s.add('#e8ecc8', '#b8c8a8', '#80a08c', '#507468', '#2c4c48', '#507468', '#80a08c', '#b8c8a8');
  const wood = s.ramp(6, '#180c18', '#301820', '#50282c', '#784438', '#a86848', '#d89860');
  const stone = s.ramp(6, '#0c1416', '#182426', '#2a3a3c', '#445656', '#6c7e78', '#a0ac9c');
  const sail = s.ramp(5, '#141c20', '#2c383a', '#4c5a56', '#7c8878', '#b8bc9c');
  const red = s.ramp(4, '#380c20', '#781828', '#b83030', '#e86848'), paint = s.ramp(3, '#907888', '#d0b8a8', '#f8f0d8');
  const rope = s.ramp(3, '#483020', '#907048', '#d8b878'), iron = s.ramp(4, '#101020', '#282c48', '#485070', '#8088a0');
  const lamp = s.add('#f8f0a0', '#f8c850', '#c87830');
  const deck = s.ramp(8, '#1c1018', '#341c20', '#502c28', '#704034', '#905840', '#b07850', '#d09c68');
  s.air = [...sky, ...sun, ...cloud, ...far, ...sea, ...glint];

  const back = new Paint(wide(0.06), 124);
  back.gradient(0, 0, back.w, 124, sky, (u, v) => v ** 1.15);
  back.disc(238, 112, 45, 45, (x, y, u, v) => { if (!(y > 88 && y % 6 === 0) && !(y > 100 && y % 6 === 1)) back.set(x, y, sun[v < -0.5 ? 2 : v < -0.1 ? 1 : 0]); });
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
  for (let y = 0; y < 60; y++) for (let k = 0; k < 9; k++) { const w = 12 + y * 0.8, x = 224 + (R() - 0.5) * (R() + 0.4) * w * 2; sean.rect(x, y, 2 + R() * 7, 1, glint[(y + k * 3) % 8]); }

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

  // The moon stands behind all of this, so the quay lies in shade but for its lamps.
  const dusk = '#040c14', glowing = [...lamp, ...glint];
  relight(barge, s, { ambient: 0.62, shade: dusk, keep: glowing, lights: [[178, 108, 60, 30, 0.6, '#f8a040']] });
  const posts = []; for (let x = 41; x < quay.w; x += 130) posts.push([x, qy(88), 54, 74, 0.75, '#f8a040']);
  relight(quay, s, { ambient: 0.42, shade: dusk, keep: glowing, lights: posts });
  relight(cargo, s, { ambient: 0.4, shade: dusk, keep: glowing, lights: posts.map(([x]) => [x * 1.1 - 4, 10, 60, 56, 0.5, '#f8a040']) });

  const tex = 1400, floor = new Uint16Array(tex * FACTOR.length);
  { // Deck planks run away from the viewer.
    const t = new Paint(tex, FACTOR.length);
    for (let i = 0; i < FACTOR.length; i++) for (let x = 0; x < tex; x++) {
      const p = Math.floor(x / 28), e = x % 28, joint = (i + p * 17) % 46 === 0;
      const grain = ((x * 7 + p * 31) % 11 === 0 && (i * 3 + x) % 7 < 4) ? -0.1 : 0;
      t.shade(x, i, deck, e === 0 || joint ? 0 : 0.34 + (i / 52) * 0.3 + ((p * 5) % 7) * 0.035 + (e === 1 ? 0.18 : 0) + grain - (i < 3 ? 0.3 : 0));
      if (i > 5 && (e === 5 || e === 23) && (i + p * 17) % 46 === 3) t.set(x, i, iron[2]);
    }
    relight(t, s, { ambient: 0.5, shade: dusk, lights: [[600, 4, 330, 90, 0.5, '#90b098'], [300, 14, 130, 44, 0.45, '#f8a040'], [900, 14, 130, 44, 0.45, '#f8a040']], more: (x, y) => (y < 9 ? -0.04 * (9 - y) : 0) });
    floor.set(t.px);
  }

  const crowd = [[64, 0, 'a'], [88, 5, 'b'], [182, 3, 'a'], [212, 2, 'b'], [340, 1, 'a'], [362, 4, 'b'], [448, 15, 'a'], [476, 14, 'b'], [500, 0, 'a'], [588, 5, 'b'], [616, 3, 'a']];

  // Between the camera and the fight: mooring gear at the edge of the quay.
  const coil = (p, x) => { for (let r = 0; r < 4; r++) p.gradient(x + r * 3, 17 - r * 4, 40 - r * 6, 4, rope, (u, q) => 0.75 - Math.abs(u - 0.6) * 1.2 - (q > 0.7 ? 0.4 : 0)); };
  const bollard = (p, x) => { p.column(x + 3, 6, 14, 15, iron); p.gradient(x, 3, 20, 4, iron, (u, q) => 1.1 - Math.abs(u - 0.6) * 1.4 - q * 0.4); };
  const fish = (p, x) => { p.box(x, 9, 46, 13, [wood[0], wood[2], wood[4]]); p.rect(x + 1, 15, 44, 1, wood[0]); for (let i = 0; i < 6; i++) { p.poly([[x + 4 + i * 6, 9], [x + 7 + i * 6, 5 - (i % 2)], [x + 11 + i * 6, 9]], iron[2 + (i % 2)]); p.set(x + 7 + i * 6, 7, paint[2]); } };
  const pots = (p, x) => { for (const [a, b] of [[0, 34], [30, 26]]) for (let k = 0; k <= b; k++) { const y = 21 - Math.sqrt(Math.max(0, 1 - ((k - b / 2) / (b / 2)) ** 2)) * 15; for (let j = Math.ceil(y); j < 22; j++) if (j - y < 1.5 || (k + j) % 5 === 0 || (k - j + 50) % 5 === 0) p.set(x + a + k, j, rope[j - y < 1.5 ? 2 : 0]); } };
  const gear = nearBy([[60, coil], [250, bollard], [384, fish], [560, coil], [604, bollard], [752, pots], [900, fish]]);
  return {
    name: "WIDOW'S QUAY", wind: 0.3, colors: s.colors, lamps: lamp, crowdPalette: CROWD_PALETTES[0],
    hours: [
      { all: [0.66, 0.7, 0.9, 0.2], parts: [[glint, [0.7, 0.85, 1.2, 0.5]]], set: [[sky, '#020408', '#040a14', '#081424', '#102438', '#284458'], [sun, '#8ca0b0', '#b4c8d0', '#d8e8e8'], [cloud, '#040810', '#0c1824', '#1c3040', '#3c5868']] }, // the fog comes in, and the moon goes
      { all: [1.14, 0.78, 0.76, 0.1], parts: [[glint, [1.05, 0.55, 0.4, 0.2]], [sea, [1.5, 0.7, 0.7, 0.2]]], set: [[sky, '#0c0408', '#280810', '#581018', '#982820', '#d86038', '#f0a868'], [sun, '#f06040', '#f89060', '#f8c898'], [cloud, '#180408', '#480c14', '#902420', '#e06038']] }, // red at morning
    ],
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
      for (let i = 0; i < 5; i++) { const x = ((i * 131 + t * (0.18 + (i % 3) * 0.06) - cam * 0.5) % (W + 200) + W + 200) % (W + 200) - 100; v.mesh(x, 116 + (i * 13) % 34, 64, 5 + (i % 3) * 2, cloud[3]); } // fog on the water
      v.layer(quay, cam * 0.72, 40);
      watchers(v, crowd, cam, t, excited, 178);
      v.layer(cargo, cam * 0.8, 128);
      drawFloor(v, cam, floor, tex);
      drawGulls(v, t, cam, paint[2], iron[2]);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      for (let i = 0; i < 3; i++) { const x = ((i * 211 - t * 0.3 - cam * 1.1) % (W + 240) + W + 240) % (W + 240) - 120; v.mesh(x, 206 + (i % 2) * 8, 84, 6, cloud[3]); }
    },
  };
}

function drawGulls(v, t, cam, light, dark) {
  for (const [p, y, sp] of [[0, 34, 0.35], [190, 52, 0.28], [330, 26, 0.42]]) {
    const x = Math.floor(((p + t * sp - cam * 0.1) % 460 + 460) % 460) - 30, up = Math.floor(t / 10 + p) % 4, w = [2, 0, -2, 0][up];
    for (const s of [-1, 1]) for (let i = 1; i < 6; i++) v.plot(x + i * s, y - Math.round((i < 3 ? i : 5 - i * 0.5) * w * 0.5), i > 4 ? dark : light);
    v.plot(x, y, light); v.plot(x, y + 1, dark);
  }
}
