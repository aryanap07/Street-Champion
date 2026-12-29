// The large busts of the select, versus and result screens, in the fighters' own palettes.
// Coordinates: 0..112 across, 0..112 up, facing right. mood is 'set', 'win' or 'lose'.
import { Plate, smooth } from './rig.js';

const c = { INK: 1 };
const O = { COAT: [2, 3, 4, 5, 6], SKIN: [7, 8, 9, 10, 11], WOOL: [12, 13, 14, 15], PANTS: [17, 18, 19, 20], HAIR: [21, 22, 23, 24], RED: [25, 26, 27], BRASS: [28, 29, 30] };
const B = { SKIN: [2, 3, 4, 5, 6], WAX: [7, 8, 9, 10, 11], SHIRT: [12, 13, 14, 15], LEATHER: [17, 18, 19, 20], FIRE: [25, 26, 27, 28] };

const curve = (g, color, pts, r) => g.line(color, open(pts), r);
// open is a smooth line through the points, without closing it.
function open(pts) {
  const p = [pts[0], ...pts, pts[pts.length - 1]], out = [];
  for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < 6; k++) {
    const t = k / 6, [a, b, d, e] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t ** 3)));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function eye(g, x, y, w, { white, iris, lid, lash, mood }) {
  if (mood === 'lose') { curve(g, lash, [[x - w, y + 1], [x, y - 1.4], [x + w, y + 0.6]], 0.9); return; }
  g.form([white, white], [[x - w, y + 0.4], [x - w * 0.3, y + 2.8], [x + w, y + 1.4], [x + w * 0.7, y - 1.8], [x - w * 0.5, y - 1.8]], { curve: false, flat: 1 });
  g.dab(iris, [x + w * 0.24, y + 0.2], 3, 4); g.dab(lash, [x + w * 0.34, y + 0.2], 1, 3);
  curve(g, lash, [[x - w - 1, y + 0.6], [x - w * 0.3, y + 3.2], [x + w + 0.6, y + 1.6]], 0.9);
  curve(g, lid, [[x - w, y + 4.4], [x, y + 5.6], [x + w, y + 3.6]]);
}

function ossa(p, mood) {
  // The pole stands behind the shoulder.
  p.group(c.INK, (g) => { for (let i = 0; i < 9; i++) g.limb(i % 2 ? [21, 23, 24] : O.RED, [16 + i * 0.7, -4 + i * 13], [16.7 + i * 0.7, 9 + i * 13], [3.4]); });
  p.group(c.INK, (g) => { g.ball(O.BRASS, [20, 66], 5.4); g.dab(O.BRASS[2], [21, 68], 2, 2); });
  // Braid over the far shoulder.
  p.group(c.INK, (g) => { for (let i = 0; i < 8; i++) g.form(O.HAIR, [[27 - i * 1.6, 70 - i * 7], [35 - i * 1.8, 66 - i * 7], [30 - i * 1.5, 58 - i * 7], [21 - i * 1.4, 63 - i * 7]], { bias: i % 2 ? -0.1 : 0.12 }); });
  p.group(c.INK, (g) => {
    g.form(O.COAT, [[2, -6], [4, 14], [14, 27], [34, 35], [54, 33], [76, 33], [92, 25], [103, 12], [106, -6]], { round: 0.5 });
    curve(g, O.COAT[0], [[18, 24], [20, 12], [16, -4]]); curve(g, O.COAT[1], [[22, 26], [26, 14], [24, 2]]);
    curve(g, O.COAT[0], [[90, 24], [88, 10], [91, -4]]); curve(g, O.COAT[1], [[84, 26], [82, 14], [84, 4]]);
  });
  p.group(c.INK, (g) => { g.form(O.SKIN, [[40, 32], [42, 52], [66, 50], [66, 32]], { curve: false, bias: -0.35 }); });
  p.group(c.INK, (g) => {
    g.form(O.WOOL, [[34, 34], [38, 45], [54, 40], [68, 42], [72, 33], [66, 14], [58, -6], [46, -6], [40, 14]], { bias: 0.05, round: 0.6 });
    for (const [a, b, d] of [[36, 41, 71], [38, 37, 71], [40, 31, 69]]) curve(g, O.WOOL[1], [[a, b], [54, b - 6], [d, b - 1]]);
    for (const x of [46, 52, 58]) curve(g, O.WOOL[1], [[x, 26], [x + 1, 10], [x + 1, -5]]);
  });
  for (const pts of [[[24, 32], [35, 37], [44, 12], [50, -6], [34, -6], [30, 14]], [[74, 35], [82, 30], [78, 12], [68, -6], [58, -6], [68, 14]]]) {
    p.group(c.INK, (g) => { g.form(O.COAT, pts, { curve: false, bias: 0.1 }); g.line(O.COAT[4], [pts[1], pts[2]]); });
  }
  p.group(c.INK, (g) => { g.ball(O.BRASS, [37, 14], 2.6); g.ball(O.BRASS, [40, 2], 2.6); });
  // Head.
  p.group(c.INK, (g) => {
    g.form(O.SKIN, [[36, 78], [40, 94], [56, 99], [71, 92], [74, 78], [73, 66], [68, 54], [60, 47.4], [52, 50], [42, 58], [37, 68]], { round: 0.3, bias: 0.06 });
    // Planes of the cheek and jaw.
    g.form(O.SKIN, [[40, 66], [48, 64], [55, 56], [58, 49.6], [52, 50.6], [43, 58]], { bias: -0.42, curve: false });
    g.form([O.SKIN[3], O.SKIN[4]], [[60, 70], [68, 70.6], [70, 67], [64, 65]], { flat: 1, bias: 0.05 });
    curve(g, O.SKIN[1], [[50, 66], [54, 60], [55, 56]]);
    // Nose.
    curve(g, O.SKIN[1], [[63.6, 78], [65, 72], [69.6, 66.4], [66, 64.4]]); g.dab(O.SKIN[4], [67.4, 69], 2, 4); g.dab(O.SKIN[0], [65.4, 64.6], 3, 1);
    const set = { white: O.HAIR[3], iris: O.COAT[2], lid: O.SKIN[1], lash: c.INK, mood };
    eye(g, 54, 74, 5, set); eye(g, 70, 74, 3, set);
    const b = mood === 'lose' ? -2 : 0;
    curve(g, O.HAIR[0], [[46, 80 + b], [53, 83.4], [60, 80.4]], 1.4); curve(g, O.HAIR[1], [[47, 81 + b], [53, 84], [59, 81.6]], 0.8);
    curve(g, O.HAIR[0], [[66.6, 80.6], [70, 82.6], [73.6, 80]], 1.3);
    if (mood === 'win') { curve(g, O.SKIN[0], [[56, 59], [62, 56], [70, 60.4]], 1); g.line(O.HAIR[3], [[60, 57.8], [66, 58.4]], 0.7); }
    else if (mood === 'lose') { curve(g, O.SKIN[0], [[58, 56], [63, 58.4], [69, 56.4]], 1); }
    else { curve(g, O.SKIN[0], [[57.6, 58.4], [63, 57.8], [69.4, 59]], 0.9); }
    curve(g, O.SKIN[1], [[60, 54], [63, 53.4], [66, 54.4]]);
    if (mood === 'lose') { g.form([O.SKIN[1], O.RED[0]], [[45, 69], [52, 69.6], [53, 65], [47, 64]], { flat: 1, bias: -0.4 }); g.line(O.WOOL[3], [[46, 88], [54, 90]], 1.6); }
  });
  p.group(c.INK, (g) => { g.form(O.SKIN, [[36, 77], [40, 78], [42, 72], [40, 65], [36.6, 68]], { bias: -0.1 }); curve(g, O.SKIN[1], [[38.6, 75], [39.6, 71], [38.6, 68]]); g.ball(O.BRASS, [38, 63.4], 1.7); });
  p.group(c.INK, (g) => {
    g.form(O.HAIR, [[74, 88], [75, 97], [66, 105], [52, 108], [38, 103], [28, 91], [27, 76], [31, 64], [36, 62], [37, 72], [40, 82], [50, 89], [64, 90]], { round: 0.7 });
    for (const [a, b, d] of [[[70, 97], [54, 101], [38, 92]], [[72, 93], [54, 96], [40, 87]], [[62, 104], [46, 102], [34, 90]]]) curve(g, O.HAIR[1], [a, b, d]);
    curve(g, O.HAIR[0], [[33, 88], [31, 78], [33, 67]]); curve(g, O.HAIR[3], [[64, 101], [52, 104], [42, 100]], 0.8);
  });
  p.group(c.INK, (g) => { // the survey tape, with its marks
    g.form(O.RED, smooth([[27, 80], [38, 87], [54, 92], [74, 91], [75, 86.6], [54, 87], [39, 82], [28, 75]], 4), { curve: false });
    for (const [x, y] of [[34, 81.6], [41, 85], [48, 87.6], [56, 89], [64, 89.4], [71, 88.8]]) g.line(O.HAIR[3], [[x, y + 1], [x, y - 1.6]]);
  });
}

function brug(p, mood) {
  p.group(c.INK, (g) => {
    g.form(B.SHIRT, [[-6, -6], [-3, 18], [8, 34], [28, 42], [56, 40], [84, 42], [102, 32], [112, 16], [116, -6]], { round: 0.55 });
    curve(g, B.SHIRT[0], [[14, 32], [20, 18], [16, 0]]); curve(g, B.SHIRT[0], [[98, 32], [93, 18], [97, 0]]); curve(g, B.SHIRT[1], [[24, 36], [29, 24], [27, 10]]);
  });
  p.group(c.INK, (g) => {
    g.form(B.LEATHER, [[30, 28], [82, 28], [90, -6], [22, -6]], { curve: false });
    g.line(B.LEATHER[3], [[31, 25], [82, 25]]); g.line(B.LEATHER[0], [[31, 23.4], [82, 23.4]]);
    for (let x = 33; x < 82; x += 4) g.dab(B.LEATHER[3], [x, 21.4], 2, 1);
  });
  for (const [a, b] of [[[34, 27], [18, 44]], [[78, 27], [94, 44]]]) p.group(c.INK, (g) => { g.limb(B.LEATHER, a, b, [4.4]); g.ball(B.FIRE, a, 3); });
  p.group(c.INK, (g) => { // spilled wax
    g.form(B.WAX, [[42, 24], [64, 24], [63, 8], [60, 2], [57, 9], [54, 12], [51, 1], [47, -4], [44, 4]], { round: 0.6 });
    g.dab(B.WAX[4], [47, 18], 2, 5);
  });
  p.group(c.INK, (g) => { g.form(B.SKIN, [[34, 38], [36, 58], [78, 58], [80, 38], [58, 30]], { bias: -0.32 }); });
  p.group(c.INK, (g) => { // wick of hair
    const f = mood === 'lose' ? -7 : 0;
    g.form(B.FIRE, [[42, 98], [43, 106], [50, 113 + f], [48, 121 + f * 1.6], [58, 114 + f], [65, 106], [66, 98]], { round: 0.8, bias: 0.05 });
    g.form([B.FIRE[2], B.FIRE[3]], [[48, 99], [50, 106], [54, 111 + f], [58, 106], [59, 99]], { flat: 1, bias: 0.2 });
  });
  p.group(c.INK, (g) => {
    g.form(B.SKIN, [[29, 66], [29, 84], [38, 98], [54, 103], [70, 99], [80, 86], [82, 70], [78, 52], [60, 44], [40, 48]], { round: 0.55, bias: 0.06 });
    curve(g, B.SKIN[1], [[46, 96], [56, 94], [70, 95]]); curve(g, B.SKIN[1], [[48, 92.6], [57, 91], [70, 91.6]]);
    curve(g, B.SKIN[4], [[46, 99.6], [54, 100.6], [60, 100]], 0.9);
    const set = { white: B.WAX[4], iris: B.LEATHER[1], lid: B.SKIN[1], lash: c.INK, mood };
    eye(g, 53, 77, 5, set); eye(g, 74, 77, 3.6, set);
    curve(g, B.SKIN[1], [[48, 71.6], [53, 70.4], [58, 72]]);
    g.form(B.SKIN, [[63, 80], [68, 80], [75, 70], [73, 64], [64, 64], [61, 69]], { round: 0.8, bias: 0.12 });
    curve(g, B.SKIN[0], [[62, 66], [65, 63.6], [73, 64.4]]);
    curve(g, B.SKIN[1], [[60, 72], [57, 67], [58, 62]]);
    // An old burn on the brow.
    g.line(B.SKIN[4], [[42, 90], [47, 86]]); g.line(B.SKIN[4], [[43, 87], [46, 84.6]]);
  });
  p.group(c.INK, (g) => { g.form(B.SKIN, [[27, 80], [33, 82], [36, 74], [33, 65], [27, 68]], { bias: -0.05 }); curve(g, B.SKIN[1], [[30, 78], [33, 74], [30, 70]]); });
  p.group(c.INK, (g) => { // brows
    const d = mood === 'lose' ? -3 : 0;
    g.form(B.FIRE, [[43, 83 + d], [47, 88 + d], [61, 85.4], [62, 82], [54, 83]], { bias: 0.05 }); g.form(B.FIRE, [[68, 82.4], [69, 86], [79, 87 + d], [80, 83 + d], [74, 83]], { bias: 0.05 });
  });
  p.group(c.INK, (g) => { // beard
    g.form(B.FIRE, [[30, 68], [35, 64], [44, 62], [60, 63], [76, 62], [83, 66], [86, 54], [82, 40], [72, 29], [58, 24], [44, 29], [34, 40], [29, 54]], { round: 0.85, bias: -0.06 });
    for (const pts of [[[36, 60], [38, 48], [46, 36]], [[43, 57], [46, 44], [54, 32]], [[78, 58], [78, 46], [70, 34]], [[70, 50], [70, 42], [63, 30]], [[33, 54], [36, 44], [40, 38]]]) curve(g, B.FIRE[0], pts);
    for (const pts of [[[40, 58], [42, 47], [49, 36]], [[74, 56], [75, 46], [67, 34]], [[56, 46], [56, 38], [58, 29]]]) curve(g, B.FIRE[3], pts);
    if (mood === 'win') { g.form([c.INK, B.SHIRT[1]], [[53, 55], [66, 56], [76, 56], [72, 48], [60, 47]], { flat: 1, bias: -1 }); g.line(B.WAX[3], [[56, 55], [74, 55.4]], 1); }
    else if (mood === 'lose') g.form([c.INK, B.SHIRT[0]], [[58, 52], [66, 54], [73, 52], [66, 50]], { flat: 1, bias: -1 });
    else curve(g, c.INK, [[56, 52.4], [66, 53.4], [75, 52]], 1);
  });
  p.group(c.INK, (g) => { // moustache
    g.form(B.FIRE, [[66, 64], [56, 63], [47, 57], [42, 58], [47, 65], [58, 68.4], [66, 66]], { bias: 0.12 }); g.form(B.FIRE, [[66, 64], [75, 63], [83, 58], [86, 60], [82, 66], [74, 68], [67, 66]], { bias: 0.12 });
    curve(g, B.FIRE[0], [[62, 65], [54, 62], [47, 58]]); curve(g, B.FIRE[0], [[70, 65], [77, 63], [83, 60]]);
  });
}

export function portrait(char, mood = 'set') {
  const p = new Plate(112, 124, 0, 124, 1);
  (char === 0 ? ossa : brug)(p, mood);
  return { w: p.w, h: p.h, ox: 56, oy: 124, px: p.px };
}
