// Bystanders: six townspeople, seen from the front, in three poses each (still, leaning, cheering).
import { Plate } from './rig.js';

const INK = 1, SK1 = [2, 3, 4], SK2 = [5, 6, 7], A = [8, 9, 10], B = [11, 12, 13], C = [17, 18, 19], D = [20, 21, 22], HA = [23, 24, 25], HB = [26, 27, 28], PALE = [29, 30, 31];
const set = (ink, ...r) => ['#000000', ink, ...r.slice(0, 4).flat(), '#000000', '#000000', '#000000', ...r.slice(4).flat()];
// One palette per stage: the same people in the light of dusk, and of candles.
export const CROWD_PALETTES = [
  set('#180c20', ['#602838', '#a05848', '#e09868'], ['#301420', '#603038', '#a06050'], ['#202850', '#384880', '#6870a0'], ['#501830', '#883040', '#c05850'],
    ['#403020', '#786038', '#b89858'], ['#183038', '#305860', '#609088'], ['#201018', '#483038', '#806058'], ['#602818', '#a85828', '#e09848'], ['#786078', '#b8a0a0', '#f0d8b8']),
  set('#0c0608', ['#482018', '#985030', '#e8a060'], ['#241010', '#502818', '#985830'], ['#141828', '#2c3448', '#585c68'], ['#381014', '#702820', '#b85830'],
    ['#302010', '#604020', '#a87838'], ['#102020', '#28403c', '#506858'], ['#100808', '#302018', '#604830'], ['#481808', '#904018', '#d88838'], ['#605040', '#a88860', '#f0d8a0']),
];
const PEOPLE = [
  { skin: SK1, coat: A, hair: HA, w: 11, h: 58, hat: 'cap' }, { skin: SK2, coat: B, hair: HA, w: 10, h: 54, hat: 'scarf' },
  { skin: SK1, coat: C, hair: HB, w: 13, h: 57, beard: true }, { skin: SK2, coat: PALE, hair: HA, w: 11, h: 60 },
  { skin: SK1, coat: D, hair: PALE, w: 10, h: 52, hat: 'bun' }, { skin: SK1, coat: B, hair: HB, w: 9, h: 46, hat: 'cap' },
];

function drawPerson(p, pose) {
  const g = new Plate(48, 84, 24, 82), { skin, coat, hair, w, h } = p, dy = pose === 1 ? -1 : pose === 2 ? 2 : 0, top = h + dy, sh = top - 17, lean = pose === 1 ? 1 : 0;
  const hands = pose === 2 ? [[-w - 3, top + 9], [w + 3, top + 8]] : pose === 1 ? [[-w + 1, sh - 18], [w + 2, sh - 3]] : [[-w + 1, sh - 19], [w - 1, sh - 19]];
  const arm = (i) => {
    const s = i ? 1 : -1, a = [s * (w - 1.6) + lean, sh - 1], b = hands[i], e = pose === 2 ? [s * (w + 5), sh + 6] : [s * (w + 2.4), (a[1] + b[1]) / 2 - 2];
    g.group(INK, () => { g.limb(coat, a, e, [3.6, 3]); g.limb(coat, e, b, [3, 2.6]); });
    g.group(INK, () => g.ball(skin, b, 2.8));
  };
  if (pose !== 2) arm(0);
  g.group(INK, () => {
    g.form(coat, [[-w * 0.8, 0], [-w * 0.9, sh * 0.5], [-w + lean, sh - 2], [-4 + lean, sh + 3], [4 + lean, sh + 3], [w + lean, sh - 2], [w * 0.9, sh * 0.5], [w * 0.8, 0]], { curve: false });
    g.line(coat[0], [[lean, sh + 2], [0, 4]]); g.line(coat[0], [[-w, sh * 0.55], [w, sh * 0.55]]);
    g.form(PALE, [[-3 + lean, sh + 3], [3 + lean, sh + 3], [lean, sh - 5]], { curve: false });
  });
  g.group(INK, () => {
    const y = sh + 3, x = lean * 1.6;
    g.form(skin, [[x - 5, y + 4], [x - 5.4, y + 9], [x - 3, y + 13], [x + 3, y + 13], [x + 5.4, y + 9], [x + 5, y + 4], [x, y - 0.4]], { round: 0.4 });
    g.dab(INK, [x - 2.4, y + 6.4], 1, 2); g.dab(INK, [x + 2.6, y + 6.4], 1, 2);
    if (pose === 2) g.dab(INK, [x, y + 2.6], 3, 2); else g.dab(skin[0], [x, y + 2.8], 3, 1);
    if (p.beard) g.form(hair, [[x - 5.4, y + 5], [x - 2, y + 4], [x + 2, y + 4], [x + 5.4, y + 5], [x + 3, y - 2], [x - 3, y - 2]], {});
    g.form(hair, [[x - 6, y + 7], [x - 6, y + 12], [x - 2, y + 15], [x + 3, y + 15], [x + 6, y + 12], [x + 6, y + 7], [x + 4, y + 10], [x - 4, y + 10]], {});
  });
  const y = sh + 3, x = lean * 1.6;
  if (p.hat === 'cap') g.group(INK, () => { g.form(coat, [[x - 7, y + 10], [x - 6, y + 15], [x, y + 17], [x + 6, y + 15], [x + 7, y + 10]], {}); g.line(coat[0], [[x - 7, y + 11], [x + 7, y + 11]], 0.9); });
  if (p.hat === 'scarf') g.group(INK, () => g.form(PALE, [[x - 6.6, y + 6], [x - 6, y + 13], [x, y + 16.6], [x + 6, y + 13], [x + 6.6, y + 6], [x + 4, y + 11], [x - 4, y + 11]], {}));
  if (p.hat === 'bun') g.group(INK, () => g.ball(hair, [x, y + 17], 3.4));
  if (pose === 2) arm(0);
  arm(1);
  return g.trim();
}
const cache = new Map();
export function bystander(who, pose) {
  const k = who * 3 + pose;
  if (!cache.has(k)) cache.set(k, drawPerson(PEOPLE[who], pose));
  return cache.get(k);
}
