// Platform Nine, long after the last announcement: the last train stands with its lamps lit and waits
// for whoever is late. Eden Ash has heard a voice she knows in the third carriage. Snow blows in where the roof ends.
import { blend } from '../gfx.js';
import { Paint, Swatch, STAGE_BASE, rng } from './paint.js';
import { CROWD_PALETTES } from './crowd.js';
import { relight } from './light.js';
import { drawFloor, drawNear, drift, floorOf, nearBy, watchers, wide } from './scene.js';

export function platform() {
  const s = new Swatch(), R = rng(150), TURN = Math.PI * 2;
  const sky = s.ramp(7, '#080c20', '#101c3c', '#1c3058', '#30487c', '#50689c'), glass = s.ramp(5, '#101c34', '#1c3050', '#304c74', '#507098'), hill = s.ramp(3, '#080c1c', '#101830', '#1c2848');
  const iron = s.ramp(6, '#06080e', '#101820', '#1c2c34', '#304850', '#507078', '#88a8a8'), coach = s.ramp(9, '#10040c', '#280814', '#48101c', '#701828', '#982834', '#c04840', '#e88868'), cream = s.ramp(5, '#584038', '#907058', '#c8a880', '#f0d8a8', '#f8f8e0');
  const brass = s.ramp(5, '#302010', '#705018', '#b88828', '#e8c050', '#f8f0b0'), warm = s.ramp(5, '#803818', '#c06820', '#f0a030', '#f8d060', '#f8f0b0'), lamp = s.add('#f8f8e0', '#f8e090', '#f0a840'), halo = s.add('#a07848', '#685848', '#404450');
  const black = s.ramp(4, '#040408', '#0c0c14', '#1c1c28', '#343444'), slab = s.ramp(9, '#0c0e18', '#181c2a', '#282e40', '#3c4458', '#586074', '#808898', '#b8b8b8'), line = s.add('#e8b830', '#a07820'), steam = s.add('#586078', '#8088a0', '#b0b8c8'), snow = s.add('#f8f8f8', '#c0c8e0', '#8898c0'), red = s.add('#f84838', '#901820');
  const hide = s.ramp(5, '#200c08', '#482010', '#784020', '#a86838', '#d8a068');
  const veil = s.ramp(5, '#1c3058', '#283c68', '#344a78', '#48608c');
  s.air = [...sky, ...hill, ...veil];

  // Beyond the roof: hills under snow and a signal box.
  const back = new Paint(wide(0.1), 176);
  back.gradient(0, 0, back.w, 120, sky, (u, v) => Math.min(1, 0.1 + v * 1.7));
  for (let x = 0; x < back.w; x++) for (const [y0, amp, f, h] of [[34, 10, 0.021, 30], [46, 7, 0.034, 20]]) { // thin cloud, or northern lights when their hour comes
    const foot = y0 + Math.sin(x * f) * amp + Math.sin(x * f * 2.7 + 1) * 4, tall = h * (0.55 + 0.45 * Math.sin(x * 0.19 + Math.sin(x * 0.05) * 4) ** 2);
    for (let j = 0; j < tall; j++) { const k = 1 - j / tall, o = Math.floor(foot - j); if (k > ((x * 5 + o * 3) % 8) / 9) back.shade(x, o, veil, k * 0.95); }
  }
  for (let i = 0; i < 90; i++) back.set(R() * back.w, R() * 60, i % 4 ? sky[5] : snow[1]);
  for (const [k, base, amp] of [[2, 52, 9], [1, 58, 6], [0, 64, 4]]) for (let x = 0; x < back.w; x++) { const y = base - amp * (Math.sin(x * 0.018 + k * 2) + 0.4 * Math.sin(x * 0.07 + k)); back.rect(x, y, 1, 176 - y, hill[k]); if (k) back.set(x, y, snow[2]); }

  // The roof: arches of iron, with glass between them, open to the night at the end.
  const roof = new Paint(wide(0.32), 176), mid = Math.round(192 + 228 * 0.32);
  for (let y = 0; y < 176; y++) for (let x = 0; x < roof.w; x++) {
    const u = (x - mid) / 330, v = (150 - y) / 168, d = Math.sqrt(u * u + v * v); // rings of the vault, one inside the other
    if (d < 0.76) continue;
    const k = (Math.log(d / 0.76) / 0.2), rib = k % 1, a = Math.atan2(v, u), bar = Math.abs(((a / Math.PI) * 26 + 0.5) % 1 - 0.5);
    if (rib < 0.17) roof.shade(x, y, iron, 0.42 + (rib < 0.05 ? 0.4 : rib > 0.13 ? -0.3 : 0) - k * 0.05); else if (bar < 0.045) roof.set(x, y, iron[1]); else roof.shade(x, y, glass, 0.55 - k * 0.07 + Math.sin(a * 9 + Math.floor(k) * 2) * 0.1 + ((Math.floor((a / Math.PI) * 26 + 0.5) * 7 + Math.floor(k) * 5) % 11 === 0 ? 0.25 : 0));
  }
  for (let x = 20; x < roof.w; x += 66) for (let y = 40; y < 176; y++) if (!roof.get(x, y) && Math.abs(x - mid) > 90) roof.rect(x, y, 3, 1, iron[2]);

  // The train: crimson coaches lined with gold, every compartment lit.
  const train = new Paint(wide(0.62), 122), windows = []; // y 58..180
  const T = 8, L = 212;
  for (let c0 = -96, n = 0; c0 < train.w; c0 += L + 8, n++) {
    train.poly([[c0 + 3, T + 6], [c0 + 12, T], [c0 + L - 12, T], [c0 + L - 3, T + 6], [c0 + L, T + 11], [c0, T + 11]], (x, y) => train.shade(x, y, black, 0.8 - (y - T) / 14)); for (const q of [30, 84, 138, 188]) { train.rect(c0 + q, T - 4, 10, 4, black[2]); train.rect(c0 + q, T - 4, 10, 1, black[3]); }
    for (let i = 0; i < L; i++) if (R() < 0.8) train.rect(c0 + i, T - 1 + (i < 12 || i > L - 12 ? 4 : 0), 1, 1 + (R() < 0.5 ? 1 : 0), snow[R() < 0.6 ? 0 : 1]);
    train.gradient(c0, T + 11, L, 82, coach, (u, v) => 0.72 - v * 0.42 - Math.abs(u - 0.5) * 0.08);
    train.gradient(c0, T + 12, L, 38, cream, (u, v) => 0.62 - v * 0.2); // cream above, crimson below
    for (const y of [T + 11, T + 50, T + 54, T + 82]) { train.rect(c0, y, L, 1, brass[3]); train.rect(c0, y + 1, L, 1, brass[1]); }
    for (let i = 0; i < 6; i++) {
      const x = c0 + 9 + i * 34, door = i === 0 || i === 5, w = door ? 16 : 25;
      if (door) { train.rect(x - 4, T + 14, 24, 77, coach[2]); train.gradient(x - 3, T + 15, 22, 75, coach, (u, v) => 0.62 - v * 0.3 - Math.abs(u - 0.5) * 0.2); train.rect(x + 16, T + 56, 2, 7, brass[4]); for (const y of [60, 74]) train.box(x - 1, T + y, 16, 11, [coach[6], coach[3], coach[1]]); }
      train.rect(x - 1, T + 17, w + 2, 30, brass[2]); train.rect(x - 1, T + 17, w + 2, 1, brass[4]);
      const X = x, Y = T + 18; train.gradient(X, Y, w, 28, warm, (u, v) => 0.86 - v * 0.55 - Math.abs(u - 0.5) * 0.35);
      if (!door) {
        train.rect(X, Y, w, 5, coach[4]); for (let q = 0; q < w; q += 3) train.rect(X + q, Y + 5, 2, 1 + (q % 2), coach[5]); // a pelmet, a lamp, somebody going home
        train.disc(X + w / 2, Y + 20, 3.6, 4, coach[6]); train.rect(X + w / 2, Y + 24, 1, 4, brass[1]);
        const who = (n * 5 + i * 3) % 7; if (who < 4) { const q = X + 6 + who * 3, dark = coach[0]; train.disc(q, Y + 14, 3.2, 4, dark); for (let j = 18; j < 28; j++) train.rect(Math.max(X, q - Math.min(6, j - 14)), Y + j, Math.min(6, j - 14) * 2 - Math.max(0, X - q + Math.min(6, j - 14)), 1, dark); if (who === 1) { train.rect(q - 5, Y + 11, 10, 1, dark); train.rect(q - 3, Y + 8, 6, 3, dark); } if (who === 2) train.disc(q - 1, Y + 9, 2, 2, dark); }
        windows.push([x + w / 2, T + 32]);
      }
      train.line(X + 2, Y + 16, X + 12, Y + 6, cream[4]); train.line(X + 3, Y + 18, X + 15, Y + 6, warm[4]);
    }
    train.rect(c0, T + 93, L, 5, black[2]); train.rect(c0, T + 93, L, 1, black[3]); train.rect(c0 + L - 1, T + 9, 10, 84, black[1]); for (let y = T + 22; y < T + 90; y += 4) train.rect(c0 + L, y, 8, 1, black[3]);
    train.rect(c0, T + 98, L, 16, black[0]); for (const q of [20, 48, L - 58, L - 30]) train.disc(c0 + q + 5, T + 106, 11, 11, (x, y, u, v) => { const d = Math.hypot(u, v); train.set(x, y, d > 0.86 ? iron[4] : d > 0.72 ? iron[1] : d < 0.2 ? brass[2] : Math.abs((Math.atan2(v, u) / TURN * 9 + 9) % 1 - 0.5) < 0.18 ? iron[2] : black[0]); });
  }
  const shining = [...warm, ...lamp, ...halo, ...snow, ...line, ...red, ...steam], gloom = '#04081c';
  relight(roof, s, { ambient: 0.5, shade: gloom, keep: shining, lights: [[mid, 176, 260, 90, 0.4, '#f8b058']] });
  relight(train, s, { ambient: 0.42, shade: gloom, keep: shining, lights: [...windows.map(([x, y]) => [x, y, 30, 34, 0.35, '#f8a040']), ...[80, 270, 460, 640].map((x) => [x, 6, 100, 100, 0.55, '#f8d8a0'])] });

  // The platform's own furniture: lamps, benches, a clock that stopped at ten to two.
  const front = new Paint(wide(0.8), 176), bulbs = [], POSTS = [96, 278, 470, 652], CLOCK = 374;
  for (const x of POSTS) {
    for (const d of [-26, 26]) front.glow(x + d, 40, 26, halo, () => true);
    front.column(x - 3, 22, 7, 158, iron); front.column(x - 5, 140, 11, 40, iron); for (const y of [22, 70, 138]) { front.rect(x - 6, y, 13, 3, iron[4]); front.rect(x - 6, y, 13, 1, iron[5]); }
    front.rect(x - 28, 20, 57, 2, iron[3]); front.rect(x - 28, 20, 57, 1, iron[5]); front.disc(x, 18, 3, 4, brass[3]);
    for (const d of [-1, 1]) { for (let a = 0; a < 26; a++) { const q = (a / 26) * TURN * 1.2; front.rect(x + d * (9 + Math.cos(q) * (6 - a * 0.18)), 29 + Math.sin(q) * (6 - a * 0.18), 1.4, 1.4, iron[4]); } const X = x + d * 26; front.rect(X, 21, 1, 8, iron[4]); front.poly([[X - 6, 34], [X - 3, 29], [X + 4, 29], [X + 7, 34]], iron[2]); front.disc(X + 0.5, 39, 6, 6.4, lamp[1]); front.disc(X + 0.5, 38.6, 3.6, 4, lamp[0]); front.rect(X - 6, 34, 13, 1, brass[3]); bulbs.push([X, 40]); }
  }
  { const x = CLOCK, y = 44; for (const d of [-13, 13]) front.rect(x + d, 0, 2, 32, iron[2]); front.disc(x, y, 21, 21, iron[2]); front.disc(x, y, 19.6, 19.6, brass[3]); front.disc(x, y, 18, 18, (a, b, u, v) => front.shade(a, b, cream, 0.99 - Math.max(0, u + v) * 0.22)); front.disc(x, y - 23, 3, 3, brass[4]);
    for (let h = 0; h < 12; h++) { const a = (h / 12) * TURN; front.line(x + Math.cos(a) * 13.4, y + Math.sin(a) * 13.4, x + Math.cos(a) * 15.8, y + Math.sin(a) * 15.8, black[0]); if (h % 3 === 0) front.disc(x + Math.cos(a) * 14.4, y + Math.sin(a) * 14.4, 1.5, 1.5, black[0]); }
    const arm = (m, len, w) => { const a = (m / 60) * TURN - Math.PI / 2; for (let q = -w; q <= w; q += 0.5) front.line(x - Math.sin(a) * q, y + Math.cos(a) * q, x + Math.cos(a) * len - Math.sin(a) * q * 0.4, y + Math.sin(a) * len + Math.cos(a) * q * 0.4, black[0]); }; arm(50, 14, 0.7); arm(9.2, 9.4, 1); front.disc(x, y, 1.8, 1.8, red[1]); }
  const bench = (x) => { for (const [y, h] of [[150, 4], [156, 4], [168, 4]]) { front.rect(x, y, 66, h, hide[3]); front.rect(x, y, 66, 1, hide[4]); front.rect(x, y + h - 1, 66, 1, hide[1]); } for (const d of [4, 58]) { front.rect(x + d, 148, 4, 34, iron[2]); front.rect(x + d, 148, 1, 34, iron[4]); } };
  bench(170); bench(560);
  const bags = (x) => { for (const [a, y, w, h, c] of [[0, 158, 34, 24, hide], [5, 144, 25, 14, coach], [36, 164, 22, 18, iron]]) { front.gradient(x + a, y, w, h, c, (u, v) => 0.72 - v * 0.35 - u * 0.12); front.rect(x + a, y, w, 1, c[c.length - 1]); for (const q of [0.2, 0.76]) front.rect(x + a + w * q, y, 2, h, c[0]); front.rect(x + a + w * 0.42, y - 2, w * 0.2, 2, brass[2]); front.rect(x + a + w / 2 - 1, y + 3, 3, 2, brass[4]); } };
  bags(338); bags(26); bags(676);
  relight(front, s, { ambient: 0.4, shade: gloom, keep: shining, lights: [...bulbs.map(([x, y]) => [x, y + 30, 70, 150, 0.55, '#f8c878']), [CLOCK, 44, 30, 30, 0.7, '#f8d8a0']] });

  // Flagstones, wet with thaw: the lamps stand on their heads in them.
  const rows = [0, 6, 13, 22, 34, 52], floor = floorOf((t, x, i) => {
    const r = rows.findIndex((q, k) => i >= q && i < (rows[k + 1] ?? 99)), w = 62, sx = x + (r % 2) * 31, c = Math.floor(sx / w), e = sx % w;
    if (i > 1 && i < 5) { t.set(x, i, line[(x * 7 + i * 3) % 17 < 2 || i === 4 ? 1 : 0]); return; }
    const wet = Math.sin(x * 0.021 + i * 0.09) + Math.sin(x * 0.047 - i * 0.16) > 0.7;
    t.shade(x, i, slab, e === 0 || i === rows[r] ? 0.1 : 0.42 + ((c * 13 + r * 7) % 9) * 0.02 + (e === 1 || i === rows[r] + 1 ? 0.12 : 0) + (wet ? -0.16 : 0) + ((x * 13 + i * 29) % 31 === 0 ? 0.07 : 0));
  });
  const shine = [180, 412, 652, 880, 1100, 1240];
  relight(floor, s, { ambient: 0.4, shade: gloom, keep: shining, more: (x, y) => shine.reduce((n, c) => n + Math.max(0, 1 - Math.abs(x - c + Math.sin(y * 1.1) * 3) / 9) * 0.5 * (y % 3 ? 1 : 0.4), 0), lights: shine.map((x) => [x, 18, 120, 46, 0.6, '#f8c070']) });
  for (let k = 0; k < 500; k++) { const x = R() * floor.w, y = 6 + R() * 45; if (Math.sin(x * 0.013) > 0.2) floor.set(x, y, snow[k % 3]); } // where it settles
  const crowd = [[140, 0, 'a'], [166, 4, 'b'], [240, 10, 'a'], [300, 3, 'b'], [326, 5, 'a'], [430, 12, 'b'], [456, 13, 'a'], [520, 8, 'b'], [600, 15, 'a'], [628, 6, 'b']];

  const trunk = (p, x) => { p.gradient(x, 3, 46, 19, hide, (u, v) => 0.8 - v * 0.45); p.rect(x, 3, 46, 1, hide[4]); p.rect(x, 9, 46, 1, hide[0]); for (const q of [7, 36]) p.rect(x + q, 3, 4, 19, hide[1]); p.rect(x + 20, 8, 6, 4, brass[3]); p.rect(x + 22, 10, 2, 2, black[0]); for (const [a, b, c] of [[13, 12, cream[3]], [28, 13, red[1]]]) p.rect(x + a, b, 7, 5, c); };
  const cage = (p, x) => { p.disc(x + 10, 10, 9.6, 9, (a, b, u, v) => { if ((a - x) % 3 === 0 || u * u + v * v > 0.86) p.set(a, b, brass[3]); }); p.rect(x, 10, 20, 9, 0); for (let q = 0; q <= 20; q += 3) p.rect(x + q, 9, 1, 11, brass[q & 1 ? 2 : 3]); p.rect(x - 1, 19, 23, 3, brass[1]); p.rect(x - 1, 19, 23, 1, brass[4]); p.disc(x + 9, 14, 3.4, 2.8, line[0]); p.set(x + 12, 13, red[0]); };
  const truck = (p, x) => { p.rect(x, 12, 62, 4, hide[2]); p.rect(x, 12, 62, 1, hide[4]); for (const q of [11, 50]) p.disc(x + q, 19, 5, 5, (a, b, u, v) => p.set(a, b, Math.hypot(u, v) > 0.7 ? iron[4] : iron[1])); p.line(x + 62, 13, x + 76, 2, iron[4]); p.line(x + 62, 14, x + 76, 3, iron[2]); p.box(x + 6, 2, 22, 10, [hide[0], hide[3], hide[4]]); p.box(x + 30, 5, 18, 7, [coach[1], coach[4], coach[6]]); };
  const gear = nearBy([[40, trunk], [212, truck], [390, cage], [520, trunk], [664, cage], [760, truck], [900, trunk]]);
  return {
    name: 'LAST TRAIN', wind: 0.55, colors: s.colors, lamps: [...warm, ...lamp, ...red], crowdPalette: CROWD_PALETTES[7],
    hours: [
      { all: [0.82, 0.9, 1.2, 0.2], set: [[sky, '#04081c', '#081430', '#0c2444', '#184058', '#286870'], [hill, '#040814', '#081824', '#10283c'], [veil, '#0c3048', '#187868', '#30b880', '#90f0b0']] }, // northern lights
      { all: [1.3, 1, 1.02, 0.05], set: [[sky, '#404878', '#785888', '#c07888', '#f0a080', '#f8d898'], [hill, '#302848', '#483c60', '#685078'], [veil, '#a06888', '#d88088', '#f0a088', '#f8c8a0']] }, // and then it is morning
    ],
    animate(pal, t) { const k = [0, 0.06, 0.02, 0.1][(t >> 4) & 3]; for (const c of halo) pal[c] = blend(s.colors[c - STAGE_BASE], '#101828', k); },
    draw(v, cam, t, excited) {
      v.layer(back, cam * 0.1, 0);
      drift(v, cam * 0.2, t, { n: 34, colors: [snow[1], snow[2]], vx: -0.35, vy: 0.4, size: 1, sway: 5, top: 0, bottom: 90 });
      v.layer(roof, cam * 0.32, 0);
      const tx = cam * 0.62;
      v.layer(train, tx, 58);
      for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { // steam from under the coaches
        const a = (t * 0.55 + i * 11 + k * 37) % 99, q = a / 99, x = 70 + k * 190 + Math.sin(i * 2.4) * 16 - a * 0.5 - tx, r = 4 + q * 15;
        if (q < 0.92) for (let j = -r * 0.6; j < r * 0.6; j += 2) { const w = r * Math.sqrt(Math.max(0, 1 - (j / (r * 0.6)) ** 2)); v.mesh(Math.round(x - w), Math.round(172 - a * 0.95 + j), Math.round(w * 2), q > 0.55 ? 1 : 2, steam[q < 0.25 ? 2 : q < 0.6 ? 1 : 0]); }
      }
      watchers(v, crowd, cam, t, excited, 178);
      v.layer(front, cam * 0.8, 0);
      drawFloor(v, cam, floor.px);
    },
    near(v, cam, t) {
      drawNear(v, cam, gear);
      drift(v, cam, t, { n: 30, colors: snow, vx: -0.7, vy: 0.7, size: 2, sway: 10, top: 0, bottom: 222 });
    },
  };
}
