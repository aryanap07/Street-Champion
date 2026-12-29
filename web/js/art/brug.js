// Brug Tallow, candle-maker. A barrel of a figure in a scorched leather apron, with forearms
// dipped so often that they are thick, pale and dripping, and a tuft of hair like a lit wick.
import { angle, add, frame, joint, lerp, mixp, polar } from './rig.js';

const INK = 1, SKIN = [2, 3, 4, 5, 6], WAX = [7, 8, 9, 10, 11], SHIRT = [12, 13, 14, 15];
const LEATHER = [17, 18, 19, 20], BOOT = [21, 22, 23, 24], FIRE = [25, 26, 27, 28];
export const PALETTES = [
  ['#000000', '#140808', '#501810', '#903820', '#d07040', '#f0a868', '#f8d8a0', '#705030', '#b89058', '#e8d098', '#f8f0c8', '#f8f8f8', '#380810', '#701820', '#b03020', '#e87038',
    '#000000', '#201008', '#482810', '#805020', '#b88840', '#101810', '#283828', '#485840', '#788860', '#601800', '#b84000', '#f08818', '#f8e060'],
  ['#000000', '#080810', '#501810', '#903820', '#d07040', '#f0a868', '#f8d8a0', '#283858', '#5078a0', '#90b8d0', '#d0e8f0', '#f8f8f8', '#102010', '#204820', '#407830', '#88b048',
    '#000000', '#181020', '#382840', '#604870', '#9078a0', '#201008', '#482818', '#784828', '#a87848', '#083850', '#1070a0', '#38b8e0', '#c0f8f8'],
];
const THIGH = 19, SHIN = 18, UPPER = 16, FORE = 17;

const STANCE = {
  hip: [-3, 38], sh: [2, 63], head: [0, 0], hL: [27, 58], hR: [8, 50], fL: [17, 0, 0], fR: [-18, 0, 0],
  tw: 0.15, face: 'set', hem: [2, 0], wick: [-3, 7],
};
const P = (o) => ({ ...STANCE, ...o });

function leg(plate, hip, foot, bend, lead) {
  const f = frame([foot[0], foot[1]], foot[2] ?? 0), ankle = f(-1, 6), dark = lead ? 0 : -0.22;
  let knee = joint(hip, ankle, THIGH, SHIN, bend);
  if (knee[1] < 9 && hip[1] > 15) knee = [knee[0], 9];
  plate.group(INK, (g) => {
    g.limb(BOOT, hip, knee, [10, 10.5, 8.4], dark);
    g.limb(BOOT, knee, mixp(knee, ankle, 0.5), [8.2, 7.6], dark);
    const n = angle(hip, knee);
    g.line(BOOT[0], [polar(knee, n + 100, 7), polar(knee, n + 40, 3)]);
    g.line(BOOT[0], [polar(mixp(hip, knee, 0.7), n - 90, 8), polar(mixp(hip, knee, 0.55), n - 90, 1)]);
  });
  plate.group(INK, (g) => { // heavy boots with a turned cuff
    g.limb(LEATHER, mixp(knee, ankle, 0.45), ankle, [7.6, 6.2, 6], dark);
    g.form(LEATHER, [f(-7, 8), f(4, 9), f(8, 7), f(14, 5.4), f(15.4, 2.6), f(15, 0), f(-7, 0)], { curve: false, bias: dark + 0.05 });
    g.line(INK, [f(-7, 0.6), f(15, 0.6)]);
    g.line(LEATHER[0], [f(8.6, 6.6), f(8.2, 1)]);
    const c = mixp(knee, ankle, 0.55), a = angle(knee, ankle);
    g.line(LEATHER[0], [polar(c, a + 90, 9), polar(c, a - 90, 9)]);
  });
}

function upperArm(plate, sh, hand, bend, lead) {
  const elbow = joint(sh, hand, UPPER, FORE, bend), dark = lead ? 0 : -0.16;
  plate.group(INK, (g) => {
    g.limb(SKIN, sh, elbow, [8.4, 8.6, 6.4], dark);
    const n = angle(sh, elbow);
    g.line(SKIN[1], [polar(mixp(sh, elbow, 0.45), n - 90, 7), polar(mixp(sh, elbow, 0.8), n - 60, 3)]);
  });
  plate.group(INK, (g) => { // torn-off sleeve
    const e = mixp(sh, elbow, 0.38), n = angle(sh, elbow);
    g.limb(SHIRT, sh, e, [9, 9.6], dark);
    g.line(SHIRT[0], [polar(e, n + 100, 8), polar(e, n + 20, 5), polar(e, n - 40, 7)]);
  });
  return elbow;
}

function waxArm(plate, elbow, hand, lead, lying) {
  const dark = lead ? 0.05 : -0.14, a = angle(elbow, hand), f = frame(hand, a), n = (q) => mixp(elbow, hand, q);
  plate.group(INK, (g) => {
    g.limb(WAX, n(-0.05), n(0.92), [6.6, 8.4, 8.6, 7.6], dark);
    // Drips always hang straight down.
    if (!lying) for (const [q, len] of [[0.25, 10], [0.55, 12.5], [0.8, 10.5]]) g.limb(WAX, n(q), add(n(q), [0, -len]), [2.6, 1.9, 1.5], dark - 0.1);
    g.line(WAX[1], [polar(n(0.12), a + 90, 6), polar(n(0.3), a + 60, 3), polar(n(0.36), a - 80, 5)]);
    g.line(WAX[1], [polar(n(0.6), a + 90, 8), polar(n(0.68), a + 50, 3), polar(n(0.64), a - 70, 6)]);
    g.dab(WAX[4], polar(n(0.45), a + 90, 4.6), 3, 1);
  });
  plate.group(INK, (g) => {
    g.form(WAX, [f(-5, 6), f(3, 7), f(8, 4), f(8, -3), f(4, -6.4), f(-5, -5)], { bias: dark + 0.05 });
    for (const y of [3.4, 0.2, -3]) g.line(WAX[1], [f(3.4, y), f(8, y)]);
    g.line(WAX[0], [f(-1, -1), f(4, -2), f(5, -5)]);
  });
}

function head(plate, neck, tilt, face, wick) {
  const f = frame(neck, tilt);
  const yell = face === 'yell' || face === 'hurt';
  plate.group(INK, (g) => { // the tuft burns on the crown
    const b = f(-2, 17), t = add(b, wick), m = mixp(b, t, 0.5);
    g.form(FIRE, [f(-6, 15), add(m, [-3.4, 0.6]), t, add(m, [2.4, -0.4]), f(2.6, 16)], { bias: 0.15 });
    g.line(FIRE[3], [f(-2, 16), add(m, [-0.4, 0])]);
  });
  plate.group(INK, (g) => {
    g.form(SKIN, [f(-8, 14), f(-4, 18.4), f(2, 18.6), f(7, 15), f(8, 9), f(7, 2), f(0, -1), f(-7, 2), f(-9, 8)], { round: 0.6, bias: 0.05 });
    g.form(SKIN, [f(-5.4, 10), f(-3, 11), f(-2.2, 8), f(-4, 5.6), f(-5.8, 7)], { bias: -0.12 });
    g.line(SKIN[0], [f(-3.6, 9.4), f(-4, 7)]);
    if (face === 'out') g.line(INK, [f(2.4, 9.6), f(6, 9.4)]);
    else if (face === 'hurt') { g.line(INK, [f(2.4, 9), f(6, 10.4)]); g.line(INK, [f(2.4, 10.4), f(5.6, 9)]); }
    else { g.dab(WAX[4], f(4.4, 9), 3, 1); g.dab(INK, f(5.2, 9), 1, 1); }
    g.form(SKIN, [f(6, 9), f(9.4, 7), f(9, 5), f(6, 5.2)], { bias: 0.15 }); // nose
  });
  plate.group(INK, (g) => { // brows, moustache and beard in one hot colour
    g.form(FIRE, [f(-6, 5), f(-2, 4), f(3, 5.6), f(8.4, 5.2), f(10, 2), f(8.6, -2), f(4, -5.4), f(-2, -3.6), f(-6.6, 0.6)], { round: 0.9, bias: -0.02 });
    g.line(FIRE[0], [f(1, 4), f(4, 2.4), f(9, 3)]);
    g.line(FIRE[1], [f(-3, 1), f(0, -2)]); g.line(FIRE[1], [f(1.4, 0), f(3.4, -3.4)]);
    if (yell) g.form([INK, SHIRT[1]], [f(3, 2.4), f(7.6, 2.6), f(7, -1.6), f(4, -1.6)], { flat: 1, bias: -1 });
  });
  plate.group(0, (g) => { g.dab(FIRE[1], f(2.6, 11.4), 1, 1, true); g.line(FIRE[1], [f(2, 11), f(7, 10.6)]); if (face !== 'out') for (const x of [2.4, 3.4, 4.4, 5.4, 6.4]) g.dab(FIRE[1], f(x, 11.6 - x * 0.12), 1, 1, true); });
}

function torso(plate, p, shR, shL) {
  const { hip, sh, hem } = p, up = angle(hip, sh) - 90, t = frame(hip, up), len = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]);
  plate.group(INK, (g) => {
    g.form(SHIRT, [t(-13, 0), t(-17, 8), t(-17, 16), [shR[0] - 5, shR[1] + 3], t(-3, len + 6), t(5, len + 6), [shL[0] + 5, shL[1] + 3], t(18, 15), t(17.6, 7), t(12, -1)], { round: 0.4 });
    g.line(SHIRT[0], [t(-15, 13), t(-10, 9)]); g.line(SHIRT[0], [t(-15.4, 7), t(-11, 4)]);
    g.line(SHIRT[0], [t(-9, len), t(-12, len - 6)]);
  });
  plate.group(INK, (g) => { // the apron: bib, belly, and a skirt that swings
    const e = (x, y) => add(t(x, y), hem);
    g.form(LEATHER, [t(-6, len + 1), t(9, len), t(13, 16), t(18.4, 8), t(16, -2), e(15.4, -14), e(2, -17), e(-9, -14), t(-9, -2), t(-9.4, 8), t(-7, 16)], { curve: false, round: 0.35 });
    g.line(LEATHER[0], [t(-10, 3), t(18, 2)], 0.9);
    g.line(LEATHER[3], [t(-10, 4.4), t(18, 3.4)]);
    g.line(LEATHER[0], [t(3, -2), e(4, -15)]); g.line(LEATHER[0], [t(-4, -4), e(-5, -13)]); g.line(LEATHER[0], [t(11, -3), e(12, -13)]);
    // Wax spilled down the front.
    g.line(WAX[3], [t(4, 15), t(4.4, 9)], 0.9); g.line(WAX[2], [t(8, 13), t(8.4, 7)], 0.8); g.dab(WAX[4], t(4, 14), 1, 2);
    g.dab(FIRE[2], t(5, 3), 4, 3); g.dab(FIRE[3], t(4.6, 3.6), 2, 1);
  });
  plate.group(INK, (g) => { // apron strap
    g.limb(LEATHER, t(-5.4, len), [shR[0] + 1, shR[1] + 5], [1.7]); g.limb(LEATHER, t(8, len - 1), [shL[0] - 1, shL[1] + 5.4], [1.7]);
  });
}

function swoosh(plate, s) { plate.group(0, (g) => g.form([FIRE[2], FIRE[3], WAX[4]], s, { curve: false, flat: 0.6 })); }

export function draw(plate, p) {
  const f = frame(p.sh, angle(p.hip, p.sh) - 90);
  const shR = f(lerp(-13, -6, p.tw), -2), shL = f(lerp(13, 7, p.tw), -2.6);
  if (p.swoosh) swoosh(plate, p.swoosh);
  let eR;
  const rear = () => { eR = upperArm(plate, shR, p.hR, p.eR ?? -1, false); };
  if (p.armBack) { rear(); waxArm(plate, eR, p.hR, false, p.spin); }
  leg(plate, [p.hip[0] - 5.6, p.hip[1] - 1], p.fR, p.kR ?? 1, false);
  leg(plate, [p.hip[0] + 6, p.hip[1] - 1.4], p.fL, p.kL ?? 1, true);
  torso(plate, p, shR, shL);
  const top = () => head(plate, add(f(2, 3), p.head), (p.head[2] ?? 0) + (angle(p.hip, p.sh) - 90) * 0.4, p.face, p.wick);
  if (!p.armsOver) top();
  if (!p.armBack) rear();
  const eL = upperArm(plate, shL, p.hL, p.eL ?? -1, true);
  if (!p.armBack) waxArm(plate, eR, p.hR, false, p.spin);
  waxArm(plate, eL, p.hL, true, p.spin);
  if (p.armsOver) top();
}

export const POSES = {
  stance: STANCE,
  crouch: P({ hip: [-6, 20], sh: [1, 40], head: [2, -1], hL: [26, 36], hR: [9, 28], fL: [17, 0, 0], fR: [-19, 0, 0], hem: [3, 6] }),
  block: P({ hip: [-5, 37], sh: [-3, 61], head: [-1, -2, -8], tw: 0.5, hL: [19, 72], hR: [15, 56], fL: [15, 0, 0], fR: [-20, 0, 0] }),
  blockLow: P({ hip: [-8, 20], sh: [-4, 39], head: [-1, -2, -8], tw: 0.5, hL: [19, 48], hR: [16, 30], fL: [15, 0, 0], fR: [-20, 0, 0], hem: [3, 6] }),

  rise: P({ hip: [0, 42], sh: [3, 66], hL: [22, 78], hR: [-20, 72], fL: [10, 13, -30], fR: [-11, 7, -50], hem: [-1, 0], wick: [-2, 5], armBack: true }),
  peak: P({ hip: [-2, 45], sh: [4, 66], head: [1, 0, -8], hL: [27, 58], hR: [-14, 56], fL: [12, 23, -20], fR: [-13, 19, -45], hem: [2, 5], wick: [-7, 5] }),
  fall: P({ hip: [-1, 44], sh: [2, 67], hL: [25, 76], hR: [-22, 74], fL: [11, 7, -14], fR: [-13, 9, -34], hem: [1, 8], wick: [-3, 11], armBack: true }),
  land: P({ hip: [-4, 26], sh: [3, 47], head: [2, -2, -8], hL: [26, 34], hR: [-10, 32], hem: [3, 5], wick: [-2, 9] }),

  lp0: P({ hip: [-5, 37], sh: [-3, 62], hL: [6, 60], hR: [8, 48], tw: 0 }),
  lp1: P({ hip: [2, 37], sh: [6, 61], head: [1, -1, -4], hL: [42, 65], hR: [6, 48], fL: [20, 0, 0], tw: 0.6, face: 'yell', wick: [-8, 4], swoosh: [[14, 75], [42, 74], [54, 65], [42, 57], [14, 55]] }),
  lp2: P({ hip: [0, 37], sh: [3, 62], hL: [30, 61], hR: [8, 49], tw: 0.3 }),

  hp0: P({ hip: [-4, 36], sh: [-5, 60], head: [1, -1, 0], hL: [4, 44], hR: [-6, 40], tw: 0.3 }),
  hp1: P({ hip: [-4, 39], sh: [-9, 63], head: [2, -1, 6], hL: [-6, 94], hR: [-18, 90], eL: 1, eR: 1, tw: 0.2, face: 'yell', armsOver: true, wick: [-5, 6] }),
  hp2: P({ hip: [0, 41], sh: [-2, 66], head: [2, -1, 0], hL: [14, 97], hR: [4, 96], eL: 1, eR: 1, fL: [21, 5, 10], tw: 0.4, face: 'yell', armsOver: true, wick: [-7, 5] }),
  hp3: P({ hip: [5, 33], sh: [15, 52], head: [2, -3, -10], hL: [50, 46], hR: [42, 41], fL: [28, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell', hem: [-3, 3], wick: [-10, 1], swoosh: [[12, 92], [36, 90], [54, 76], [62, 54], [59, 38], [47, 60], [32, 76]] }),
  hp4: P({ hip: [4, 31], sh: [13, 48], head: [3, -4, -14], hL: [46, 28], hR: [36, 25], fL: [27, 0, 0], fR: [-20, 0, 0], tw: 0.7, hem: [-1, 3], wick: [-3, 9] }),
  hp5: P({ hip: [0, 35], sh: [6, 58], head: [2, -2, -6], hL: [32, 42], hR: [16, 38], fL: [22, 0, 0], tw: 0.4 }),

  lk0: P({ hip: [-6, 35], sh: [-7, 59], hL: [14, 58], hR: [-6, 46], fL: [12, 10, 10], fR: [-17, 0, 0] }),
  lk1: P({ hip: [0, 32], sh: [-8, 54], head: [1, 0, 6], hL: [14, 60], hR: [-26, 48], fL: [36, 1, 6], fR: [-14, 0, 0], tw: 0, face: 'yell', hem: [7, 5], wick: [2, 7], swoosh: [[10, 24], [32, 24], [48, 16], [54, 4], [40, 14], [24, 18]] }),
  lk2: P({ hip: [-3, 35], sh: [-5, 58], hL: [18, 58], hR: [-8, 47], fL: [22, 2, 4], fR: [-17, 0, 0], hem: [4, 2] }),

  hk0: P({ hip: [-6, 37], sh: [-8, 60], head: [1, 0, 4], hL: [16, 60], hR: [-10, 48], fL: [8, 16, -20], fR: [-14, 0, 0], tw: 0, hem: [4, 5] }),
  hk1: P({ hip: [-2, 40], sh: [-9, 63], head: [1, 0, 6], hL: [12, 66], hR: [-22, 52], fL: [22, 32, 50], fR: [-9, 0, 0], tw: 0, hem: [8, 9] }),
  hk2: P({ hip: [12, 38], sh: [-4, 57], head: [2, -1, 8], hL: [12, 66], hR: [-28, 50], fL: [57, 27, 80], fR: [0, 0, 0], tw: 0, face: 'yell', hem: [10, 12], wick: [6, 6], swoosh: [[8, 56], [36, 56], [56, 48], [64, 32], [50, 44], [28, 48]] }),
  hk3: P({ hip: [7, 37], sh: [-3, 58], head: [1, -1, 4], hL: [15, 62], hR: [-22, 50], fL: [42, 18, 30], fR: [-6, 0, 0], tw: 0, hem: [7, 7] }),
  hk4: P({ hip: [1, 36], sh: [0, 60], hL: [22, 58], hR: [-4, 48], fL: [25, 3, 8], fR: [-14, 0, 0], tw: 0.1 }),

  alk: P({ hip: [0, 34], sh: [-3, 58], head: [1, 0, 4], hL: [20, 70], hR: [-24, 64], fL: [37, 3, -6], fR: [-2, 14, -30], face: 'yell', hem: [2, 9], wick: [-2, 10], armBack: true }),
  ahk0: P({ hip: [0, 42], sh: [1, 66], hL: [20, 70], hR: [-20, 66], fL: [18, 26, 20], fR: [-9, 16, -40], hem: [5, 8], armBack: true }),
  ahk: P({ hip: [6, 38], sh: [-5, 59], head: [1, 0, 6], hL: [12, 72], hR: [-30, 62], fL: [56, 24, 66], fR: [8, 14, -40], face: 'yell', hem: [9, 12], wick: [-4, 10], armBack: true, swoosh: [[8, 56], [36, 57], [56, 48], [64, 32], [50, 44], [28, 48]] }),

  th0: P({ hip: [-3, 37], sh: [3, 61], hL: [26, 66], hR: [14, 58], tw: 0.3 }),
  th1: P({ hip: [4, 35], sh: [11, 58], head: [1, -2, -6], hL: [40, 56], hR: [34, 38], fL: [24, 0, 0], tw: 0.6, face: 'yell', wick: [-8, 4] }),
  hold: P({ hip: [0, 38], sh: [0, 62], head: [0, -1, 6], hL: [30, 60], hR: [26, 44], fL: [19, 0, 0], tw: 0.5, face: 'yell' }),
  toss: P({ hip: [7, 33], sh: [16, 53], head: [2, -3, -12], hL: [46, 38], hR: [36, 28], fL: [29, 0, 0], fR: [-20, 0, 0], tw: 0.7, face: 'yell', hem: [-2, 4], wick: [-10, 3] }),

  hurt: P({ hip: [-7, 37], sh: [-14, 58], head: [-1, -1, 20], hL: [8, 46], hR: [-34, 44], fL: [15, 0, 0], fR: [-20, 0, 0], tw: 0, face: 'hurt', wick: [7, 5], hem: [6, 2] }),
  hurt2: P({ hip: [-5, 37], sh: [-9, 60], head: [0, -1, 10], hL: [14, 46], hR: [-26, 44], fL: [15, 0, 0], fR: [-19, 0, 0], tw: 0, face: 'hurt', wick: [2, 7] }),
  gut: P({ hip: [-9, 34], sh: [4, 52], head: [4, -4, -24], hL: [16, 34], hR: [4, 32], fL: [15, 0, 0], fR: [-20, 0, 0], tw: 0.5, face: 'hurt', wick: [7, 5] }),
  blocked: P({ hip: [-9, 35], sh: [-9, 58], head: [-1, -2, -6], tw: 0.5, hL: [12, 70], hR: [8, 54], fL: [13, 0, 0], fR: [-23, 0, 0], wick: [4, 6] }),
  grabbed: P({ hip: [-3, 38], sh: [-9, 60], head: [0, 0, 14], hL: [14, 76], hR: [-34, 72], fL: [12, 8, -20], fR: [-13, 9, -30], tw: 0, face: 'hurt', armBack: true }),
  tumble: P({ hip: [-2, 38], sh: [-8, 60], head: [-1, -1, 18], hL: [16, 74], hR: [-32, 70], fL: [22, 12, 10], fR: [0, 5, -20], tw: 0, face: 'hurt', wick: [-7, 3], hem: [8, 2], armBack: true, spin: [62, 0, 38] }),
  down: P({ hip: [-2, 38], sh: [-3, 62], head: [0, -1, 0], hL: [22, 44], hR: [4, 42], fL: [8, 0, -30], fR: [-6, 5, -30], tw: 0.7, face: 'out', hem: [0, 2], wick: [2, 6], spin: [90, 0, 0], shift: [40, 15] }),
  kneel: P({ hip: [-8, 22], sh: [3, 41], head: [3, -4, -20], hL: [24, 20], hR: [4, 14], fL: [16, 0, 0], fR: [-22, 9, -40], face: 'out', hem: [4, 6], wick: [4, 6] }),

  win0: P({ hip: [0, 40], sh: [0, 65], hL: [14, 44], hR: [-14, 44], eR: 1, eL: -1, fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0, face: 'set' }),
  win1: P({ hip: [0, 40], sh: [0, 65], head: [0, 0, 6], hL: [24, 86], hR: [-24, 84], eR: -1, eL: 1, fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0, face: 'yell', wick: [-2, 10] }),
  intro0: P({ hip: [0, 40], sh: [0, 64], head: [0, -1, -6], hL: [14, 54], hR: [4, 48], fL: [12, 0, 0], fR: [-13, 0, 0], tw: 0.2 }),
  intro1: P({ hip: [0, 39], sh: [1, 64], hL: [18, 58], hR: [10, 58], fL: [14, 0, 0], fR: [-15, 0, 0], tw: 0.2, face: 'yell', wick: [-3, 9] }),
};

for (let i = 0; i < 6; i++) {
  const b = Math.sin((i / 6) * 2 * Math.PI), c = Math.cos((i / 6) * 2 * Math.PI);
  POSES[`idle${i}`] = P({ hip: [-3, 37.6 + b * 0.5], sh: [2, 62.2 + b * 1.6], hL: [27 + c * 0.6, 57 + b * 2], hR: [8 - c * 0.6, 49.4 + b * 1.6], wick: [-3 + c * 2.6, 7 + (i % 2)] });
}
for (let i = 0; i < 8; i++) {
  const t = (i / 8) * 2 * Math.PI, step = (u) => [Math.cos(u) * 9, Math.max(0, -Math.sin(u)) * 6], [lx, ly] = step(t), [rx, ry] = step(t + Math.PI);
  const bob = Math.abs(Math.sin(t)) * 2, sway = Math.cos(t) * 1.6;
  POSES[`walk${i}`] = P({ hip: [-1, 37 + bob], sh: [4 + sway * 0.4, 61.4 + bob], hL: [28 - lx * 0.25, 57 + bob], hR: [9 - rx * 0.25, 49 + bob], fL: [13 + lx, ly, ly * -2], fR: [-14 + rx, ry, ry * -3], hem: [2 - sway, 0], wick: [-5 - sway, 6 + (i % 2)] });
}
