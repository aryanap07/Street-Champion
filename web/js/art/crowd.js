// Bystanders, in three poses each (still, moved a little, cheering). They are drawn from the hips up
// in a three-quarter view, looking to the right; whoever stands on the right is mirrored, so that all
// eyes are on the fight. Each has a trade, a build and something to do with their hands.
import { blend, pack } from '../gfx.js';
import { Plate } from './rig.js';

const INK = 1, SK1 = [2, 3, 4], SK2 = [5, 6, 7], A = [8, 9, 10], B = [11, 12, 13], C = [17, 18, 19], D = [20, 21, 22], HA = [23, 24, 25], HB = [26, 27, 28], PALE = [29, 30, 31];
const set = (k, ink, ...r) => ['#000000', ink, ...r.slice(0, 4).flat(), '#000000', '#000000', '#000000', ...r.slice(4).flat()].map((c, i) => (i < 2 ? c : blend(pack(c), ink, k))); // a step behind the fighters
// One palette per stage: the same people in the light of dusk, candles, a desk lamp, a theatre, a ward, a lighthouse, the moon, a platform.
export const CROWD_PALETTES = [
  set(0.42, '#081014', ['#583028', '#906050', '#c89878'], ['#301420', '#603038', '#a06050'], ['#202850', '#384880', '#6870a0'], ['#501830', '#883040', '#c05850'],
    ['#403020', '#786038', '#b89858'], ['#183038', '#305860', '#609088'], ['#201018', '#483038', '#806058'], ['#602818', '#a85828', '#e09848'], ['#786078', '#b8a0a0', '#f0d8b8']),
  set(0.34, '#0c0608', ['#482018', '#985030', '#e8a060'], ['#241010', '#502818', '#985830'], ['#141828', '#2c3448', '#585c68'], ['#381014', '#702820', '#b85830'],
    ['#302010', '#604020', '#a87838'], ['#102020', '#28403c', '#506858'], ['#100808', '#302018', '#604830'], ['#481808', '#904018', '#d88838'], ['#605040', '#a88860', '#f0d8a0']),
  set(0.36, '#080810', ['#502c1c', '#a06848', '#e0a880'], ['#201010', '#583428', '#986850'], ['#141c30', '#2c3c5c', '#586c90'], ['#301014', '#642028', '#a04840'],
    ['#38280c', '#745420', '#b48c48'], ['#0c2420', '#1c4c40', '#488470'], ['#100c10', '#2c2428', '#58484c'], ['#401c10', '#885030', '#c88c58'], ['#605848', '#a89c80', '#f0e8d0']),
  set(0.36, '#100408', ['#582818', '#a86848', '#e8a878'], ['#281008', '#603420', '#a06840'], ['#14101c', '#282430', '#504858'], ['#480814', '#901824', '#d04848'],
    ['#382010', '#785020', '#c89848'], ['#101c30', '#283c60', '#50709c'], ['#180808', '#38180c', '#704020'], ['#583008', '#a87020', '#e8c060'], ['#786860', '#c0b0a0', '#f8f0e0']),
  set(0.36, '#040c0c', ['#304038', '#74806c', '#b8bc9c'], ['#18201c', '#3c4434', '#747058'], ['#101c20', '#24383c', '#4c6464'], ['#281014', '#54202a', '#904048'],
    ['#282c20', '#585c40', '#98986c'], ['#0c2c24', '#1c5444', '#48907c'], ['#0c1010', '#242824', '#505448'], ['#2c2018', '#64503c', '#a08860'], ['#506460', '#98aca0', '#dce8d8']),
  set(0.36, '#080810', ['#502820', '#a06048', '#e0a078'], ['#201010', '#583028', '#986048'], ['#101c38', '#284070', '#5078a8'], ['#401018', '#902830', '#d85848'],
    ['#403008', '#a07810', '#e8c030'], ['#0c3038', '#186070', '#48a0a8'], ['#101018', '#282830', '#505060'], ['#501038', '#a02868', '#e868a0'], ['#606070', '#a8a8b8', '#e8e8f0']),
  set(0.36, '#080414', ['#482030', '#985850', '#e0a070'], ['#1c0c1c', '#502838', '#985850'], ['#100c20', '#241c3c', '#483c68'], ['#30084c', '#641c80', '#a850b8'],
    ['#402810', '#886020', '#d8a840'], ['#0c2038', '#1c4068', '#4878a0'], ['#100814', '#28182c', '#584058'], ['#501838', '#902c48', '#d06068'], ['#605878', '#a8a0c0', '#f0e8f8']),
  set(0.34, '#080814', ['#502828', '#a06450', '#e8b088'], ['#201018', '#583430', '#a06850'], ['#101c34', '#28446c', '#5880a0'], ['#480c1c', '#8c2030', '#d05848'],
    ['#3c2c14', '#806030', '#c8a058'], ['#143028', '#2c5c48', '#649478'], ['#10101c', '#2c2830', '#605058'], ['#582c10', '#985828', '#e0a058'], ['#606880', '#a8b0c0', '#f0f0f0']),
];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const LEGS = [INK, D[0], D[1]];
// act: what the arms do. cheer: what they do when somebody lands a combination.
const PEOPLE = [
  { skin: SK1, coat: A, hair: PALE, w: 10.5, h: 59, waist: 0.86, wear: 'coat', head: 'cap', act: 'pockets', cheer: 'fist', beard: true },   // 0 the harbour master
  { skin: SK2, coat: B, hair: HA, w: 9, h: 54, waist: 0.76, wear: 'apron', head: 'scarf', act: 'hips', cheer: 'both' },                    // 1 a fishwife
  { skin: SK1, coat: C, hair: HB, w: 13, h: 57, waist: 1.02, wear: 'braces', head: 'bald', act: 'cross', cheer: 'fist', beard: true },     // 2 a docker
  { skin: SK2, coat: PALE, hair: HA, w: 11.5, h: 62, waist: 0.82, wear: 'stripes', head: 'beanie', act: 'cross', cheer: 'both' },          // 3 a deckhand
  { skin: SK1, coat: D, hair: PALE, w: 9, h: 51, waist: 0.95, wear: 'shawl', head: 'bun', act: 'cup', cheer: 'clap' },                      // 4 someone's grandmother
  { skin: SK1, coat: B, hair: HB, w: 7.4, h: 44, waist: 0.84, wear: 'braces', head: 'cap', act: 'rail', cheer: 'both' },                   // 5 the errand boy
  { skin: SK1, coat: B, hair: HB, w: 8, h: 56, waist: 0.66, wear: 'strap', head: 'long', act: 'hips', cheer: 'both' },                      // 6
  { skin: SK2, coat: C, hair: HA, w: 11.5, h: 61, waist: 0.72, wear: 'vest', head: 'flat', act: 'cross', cheer: 'fist', shades: true },     // 7
  { skin: SK1, coat: A, hair: HA, w: 10, h: 60, waist: 0.76, wear: 'hood', head: 'spike', act: 'cup', cheer: 'both' },                      // 8
  { skin: SK2, coat: D, hair: HA, w: 8, h: 55, waist: 0.68, wear: 'strap', head: 'afro', act: 'camera', cheer: 'fist' },                    // 9
  { skin: SK1, coat: PALE, hair: HA, w: 8.2, h: 58, waist: 0.66, wear: 'coat', head: 'bob', act: 'cross', cheer: 'clap', shades: true },    // 10
  { skin: SK1, coat: C, hair: HB, w: 11, h: 62, waist: 0.74, wear: 'vest', head: 'mullet', act: 'shout', cheer: 'both' },                   // 11
  { skin: SK1, coat: A, hair: HA, w: 10.4, h: 61, waist: 0.82, wear: 'suit', head: 'slick', act: 'pockets', cheer: 'clap' },                // 12 evening dress
  { skin: SK2, coat: B, hair: HA, w: 7.8, h: 57, waist: 0.66, wear: 'gown', head: 'bun', act: 'glasses', cheer: 'clap' },                   // 13
  { skin: SK1, coat: C, hair: PALE, w: 12.6, h: 58, waist: 1.06, wear: 'suit', head: 'bald', act: 'glasses', cheer: 'clap', beard: true }, // 14
  { skin: SK2, coat: A, hair: HA, w: 10.6, h: 60, waist: 0.8, wear: 'apron', head: 'beanie', act: 'rail', cheer: 'both', beard: true },     // 15
];

function drawPerson(p, pose) {
  const g = new Plate(56, 92, 28, 88), { skin: K, coat: T, hair: Q, w } = p, up = pose === 2, m = pose === 1, h = p.h + (up ? 2 : m ? -1 : 0), sh = h - 16, lx = m ? 1 : 0, belt = sh - 25, wa = w * p.waist;
  const flat = (c, pts) => g.form(c, pts, { curve: false, inside: true }), base = (c, pts, curve = true) => g.form(c, pts, { curve });
  const bare = p.wear === 'vest' || p.wear === 'strap' || p.wear === 'gown', sleeve = bare ? 0.12 : p.wear === 'braces' ? 0.5 : 0.96, r = p.waist > 0.8 ? 3.2 : p.waist < 0.7 ? 2.3 : 2.9;
  const limb = (a, e, b, far) => { // one arm, sleeve and all
    const C = far ? [K[0], K[0], K[1]] : K, S = far ? [T[0], T[0], T[1]] : T;
    g.group(INK, () => { g.limb(C, a, e, [r, r * 0.86]); g.limb(C, e, b, [r * 0.86, r * 0.62]); if (sleeve > 0.12) g.limb(S, a, sleeve > 0.9 ? e : mix(a, e, sleeve * 1.6), [r + 0.5, r + 0.3]); if (sleeve > 0.9) g.limb(S, e, mix(e, b, 0.78), [r + 0.1, r * 0.8]); });
    g.group(INK, () => g.ball(C, b, r * 0.86));
  };
  const near = [-w + 1.6 + lx, sh - 1.4], far = [w - 2.2 + lx, sh - 1.4];
  const act = up ? p.cheer : p.act;
  // The far arm is behind the trunk unless it crosses it.
  if (up && act === 'both') limb(far, [w + 5, sh + 7], [w + 3, sh + 20], true); else if (up && act === 'fist') limb(far, [w + 4, sh - 9], [w - 1, sh - 17], true);
  else if (act === 'hips') limb(far, [w + 6 - (m ? 1 : 0), sh - 9], [wa + 0.6, sh - 19], true); else if (act === 'pockets' || act === 'cup') limb(far, [w + 2.4, sh - 12], [wa + 1, sh - 21], true);
  if (p.head === 'long' || p.head === 'mullet') g.group(INK, () => base(Q[0], [[-6.6 + lx, sh + 13], [-8.6 + lx, sh + 5], [-7.6 + lx, sh - (p.head === 'long' ? 9 : 3)], [2 + lx, sh - 4], [5 + lx, sh + 6]]));
  g.group(INK, () => { // legs and trunk
    base(LEGS[1], [[-wa, belt + 1], [wa, belt + 1], [wa + 0.6, 0], [-wa - 0.6, 0]], false); flat(LEGS[0], [[-wa, belt + 1], [-wa * 0.3, belt + 1], [-wa * 0.2, 0], [-wa - 1, 0]]);
    const body = [[-w + lx, sh - 3], [-w * 0.72 + lx, sh + 1], [-3 + lx, sh + 3.4], [3.6 + lx, sh + 3.4], [w * 0.76 + lx, sh + 0.6], [w + lx, sh - 4], [w * 0.92, sh - 11], [wa, sh - 17], [wa * 1.04, belt], [-wa * 1.04, belt], [-wa, sh - 17], [-w * 0.94, sh - 11]];
    base(T[1], body); flat(T[0], [[-w - 1, sh + 2], [-w * 0.5 + lx, sh - 1], [-wa * 0.5, sh - 12], [-wa * 0.3, belt], [-w - 1, belt]]); flat(T[2], [[3 + lx, sh + 1], [w * 0.76 + lx, sh - 0.4], [w * 0.84, sh - 6], [w * 0.5, sh - 4]]); flat(T[0], [[-wa, belt + 4], [wa, belt + 2.6], [wa + 1, belt], [-wa - 1, belt]]);
    const V = (c, d) => flat(c, [[-3 + lx, sh + 4], [4 + lx, sh + 4], [1.6 + lx, sh - d]]);
    if (p.wear === 'coat') { V(PALE[1], 9); g.line(T[0], [[1.6 + lx, sh - 9], [1.8, belt]]); g.line(T[2], [[4 + lx, sh + 2], [2.4 + lx, sh - 8]]); for (const y of [12, 18]) g.dab(PALE[2], [4, sh - y], 1, 1); }
    if (p.wear === 'suit') { V(PALE[2], 11); g.line(INK, [[1.4 + lx, sh + 1], [1.6 + lx, sh - 8]], 0.8); g.line(INK, [[-0.6 + lx, sh + 1], [3.4 + lx, sh + 1]], 0.9); g.line(T[2], [[4.6 + lx, sh + 1], [2.6 + lx, sh - 9]]); g.dab(B[2], [w * 0.62, sh - 5], 2, 2); }
    if (p.wear === 'apron') { flat(PALE[1], [[-wa * 0.6, sh - 8], [w * 0.62, sh - 7], [wa * 0.86, belt], [-wa * 0.8, belt]]); flat(PALE[0], [[-wa * 0.6, sh - 8], [-wa * 0.1, sh - 8], [-wa * 0.2, belt], [-wa * 0.8, belt]]); g.line(PALE[1], [[-wa * 0.5, sh - 8], [-2 + lx, sh + 2]]); g.line(PALE[1], [[w * 0.5, sh - 7], [3.4 + lx, sh + 2]]); g.line(PALE[0], [[-wa, sh - 17], [wa, sh - 16]]); V(K[1], 2); }
    if (p.wear === 'stripes') { for (let y = 2; y < 26; y += 4) g.line(A[1], [[-w, sh - y], [0, sh - y - 0.8], [w, sh - y + 0.4]]); V(K[1], 2); }
    if (p.wear === 'braces') { for (const x of [-0.46, 0.5]) g.line(D[0], [[w * x + lx, sh + 1], [wa * x, belt]], 0.8); V(K[1], 4); g.line(PALE[1], [[-3 + lx, sh + 2], [1.4 + lx, sh - 3], [4 + lx, sh + 2]]); }
    if (p.wear === 'shawl') { flat(PALE[1], [[-w, sh - 4], [-4, sh + 3], [5, sh + 3], [w, sh - 5], [2, sh - 13]]); flat(PALE[0], [[-w, sh - 4], [-4, sh + 3], [0, sh - 4], [1.6, sh - 13]]); g.line(PALE[2], [[4, sh + 1], [w - 1, sh - 5]]); }
    if (p.wear === 'hood') { flat(T[0], [[-7 + lx, sh + 1], [-3 + lx, sh + 5], [4 + lx, sh + 4], [7 + lx, sh], [2 + lx, sh - 4]]); g.line(PALE[2], [[0.6 + lx, sh - 3], [0.4 + lx, sh - 9]]); g.line(PALE[2], [[3 + lx, sh - 3], [3.4 + lx, sh - 8]]); g.line(T[0], [[-wa * 0.6, sh - 18], [wa * 0.7, sh - 17]]); }
    if (p.wear === 'vest') { V(K[1], 6); flat(K[0], [[-w - 1 + lx, sh + 2], [-w * 0.56 + lx, sh + 2], [-w * 0.66 + lx, sh - 7], [-w - 1, sh - 8]]); flat(K[1], [[w * 0.62 + lx, sh + 2], [w + 1 + lx, sh + 1], [w + 1, sh - 7], [w * 0.72, sh - 6]]); flat(T[2], [[wa * -0.1, sh - 11], [wa * 0.6, sh - 10.6], [wa * 0.6, sh - 14], [wa * -0.1, sh - 14.4]]); }
    if (p.wear === 'strap' || p.wear === 'gown') { flat(K[1], [[-w - 1 + lx, sh + 4], [w + 1 + lx, sh + 4], [w * 0.8 + lx, sh - 5], [1 + lx, sh - (p.wear === 'gown' ? 4 : 5)], [-w * 0.84 + lx, sh - 5]]); flat(K[0], [[-w - 1 + lx, sh + 4], [-3 + lx, sh + 4], [-w * 0.3, sh - 5], [-w, sh - 6]]); for (const x of [-0.5, 0.52]) g.line(T[1], [[w * x + lx, sh + 1], [w * x + lx, sh - 5]]); if (p.wear === 'gown') g.line(PALE[2], [[-2.4 + lx, sh + 1], [1.4 + lx, sh - 1], [4 + lx, sh + 1.4]]); else g.line(D[1], [[-wa, belt + 3], [wa, belt + 3.6]]); }
  });
  const X = 1 + lx * 2, Y = sh + 2 + (m ? -0.6 : 0), H = (x, y) => [X + x, Y + y];
  g.group(INK, () => g.limb([K[0], K[0], K[1]], [lx + 0.4, sh + 1], H(0, 4), [2.6]));
  g.group(INK, () => { // the head
    const j = p.waist > 0.8 ? 1 : 0;
    base(K[1], [H(-4.6, 11), H(-4.8, 6), H(-2.8 - j * 0.5, 1.4), H(1.2, -0.2 - j * 0.4), H(3.8 + j * 0.4, 1.2), H(4.9, 5), H(5.2, 8.4), H(4.6, 12.4), H(0, 14)]);
    flat(K[0], [H(-6, 12), H(-6, 3), H(-1, -1), H(3, -1), H(1, 1.6), H(-1.6, 4), H(-2.4, 12)]); g.dab(K[2], H(3.2, 6), 2, 1); g.dab(K[2], H(1, 11), 3, 1);
    if (p.shades) { g.line(INK, [H(-2.4, 8.4), H(5, 8.4)], 0.6); g.dab(INK, H(1.2, 7.6), 3, 2); g.dab(INK, H(4.6, 7.6), 2, 2); } else { g.dab(INK, H(1.2, 7.4), 1, 2); g.dab(INK, H(4.4, 7.4), 1, 2); g.line(up ? K[1] : Q[0], [H(0, 9.4), H(2, 9.6)]); g.dab(up ? K[1] : Q[0], H(4.6, 9.4), 1, 1); }
    g.dab(K[0], H(3.4, 5), 1, 1);
    if (p.beard) { base(Q[1], [H(-4.4, 7), H(-2.4, 4), H(0.6, 4.6), H(3.2, 4.2), H(4.9, 5), H(4.4, 0.4), H(1.4, -2.4), H(-2.6, 0)]); flat(Q[0], [H(-4.6, 7), H(-2.4, 4), H(-1, -2), H(-3, -1)]); }
    if (up || act === 'shout') g.dab(INK, H(2.8, 2.2), 2, 3); else g.dab(p.beard ? Q[0] : K[0], H(2.8, 2.6), 3, 1);
  });
  const hair = (pts, shade, light) => g.group(INK, () => { base(Q[1], pts); if (shade) flat(Q[0], shade); if (light) g.line(Q[2], light, 0.8); });
  const top = [H(-5.4, 6), H(-6, 10), H(-4.6, 14.4), H(0, 16), H(4.4, 15), H(5.8, 11.6), H(4, 12), H(0, 12.4), H(-2.4, 10.6), H(-3, 6.6)], back = [H(-7, 14), H(-7, 5), H(-2, 5), H(-2.6, 12)];
  if (p.head === 'cap') { hair([H(-5.4, 5), H(-5.6, 10), H(-2.6, 10), H(-3, 5.6)]); g.group(INK, () => { base(T[1], [H(-6.6, 10), H(-6, 14), H(-1, 16.6), H(5, 15), H(6.2, 11), H(0, 10.4)]); flat(T[0], [H(-7, 9), H(-7, 15), H(-3, 16), H(-2, 10)]); g.limb([T[0], T[0], T[1]], H(3, 10.8), H(8, 10), [1]); }); }
  else if (p.head === 'beanie') g.group(INK, () => { base(D[1], [H(-6, 9), H(-6, 14), H(-1, 18), H(5, 15.4), H(5.8, 10), H(0, 9.8)]); flat(D[0], [H(-7, 8), H(-7, 16), H(-2, 18), H(-2, 9)]); g.line(D[2], [H(-5, 10.6), H(5, 11)], 0.9); });
  else if (p.head === 'scarf') g.group(INK, () => { base(PALE[1], [H(-5.6, 2), H(-6.8, 8), H(-5, 15), H(0, 16.6), H(4.6, 15), H(5.6, 11), H(2, 12.4), H(-2, 11), H(-3.4, 4)]); flat(PALE[0], back); base(PALE[1], [H(-6, 4), H(-9.6, 1), H(-6.4, 0.4)]); });
  else if (p.head === 'bun') { hair(top, back, [H(0, 15), H(4, 14)]); g.group(INK, () => { g.ball(Q, H(-5, 15), 3.2); }); }
  else if (p.head === 'long' || p.head === 'mullet') hair([H(-5.4, 0), H(-7, 7), H(-5.6, 14), H(-1, 17), H(4.6, 16), H(6.4, 11.6), H(4.6, 10.6), H(2.4, 13), H(-1.6, 11.6), H(-3, 5)], back, [H(-3, 15), H(2, 15.6)]);
  else if (p.head === 'bob') hair([H(-4.4, 0), H(-7.4, 1.6), H(-7, 9), H(-5, 15), H(0, 17), H(5, 15.4), H(6.6, 9), H(5.4, 8.4), H(4.6, 11.4), H(-1.4, 11.6), H(-2.6, 5)], back, [H(-4, 14), H(2, 15.6)]);
  else if (p.head === 'afro') hair([H(-4, 4), H(-8, 6), H(-9.4, 12), H(-6, 18), H(0, 20.6), H(6, 18), H(8, 12.6), H(5.4, 10.6), H(3, 12.6), H(-1.4, 11.8), H(-3, 7)], [H(-10, 18), H(-10, 5), H(-3, 5), H(-4, 16)], [H(0, 18.6), H(4.6, 16.6)]);
  else if (p.head === 'spike') g.group(INK, () => { g.form(Q[1], [H(-5.4, 6), H(-8, 9), H(-6.4, 12), H(-8, 16), H(-4, 15.6), H(-2.4, 20), H(0, 16.6), H(3.6, 20), H(4.4, 15.6), H(8, 16), H(5.6, 11.6), H(1, 12.6), H(-2.4, 10.6), H(-3, 6)], { curve: false }); flat(Q[0], back); });
  else if (p.head === 'flat') g.group(INK, () => { g.form(Q[1], [H(-5.2, 6), H(-5.8, 12), H(-5.6, 17), H(5.6, 18), H(5.6, 11.6), H(-2, 11.6), H(-3, 6.4)], { curve: false }); flat(Q[0], back); });
  else if (p.head === 'slick') hair(top, back, [H(-3, 14.6), H(3, 14.8)]); else if (p.head === 'bald') { g.group(INK, () => { base(Q[1], [H(-5.4, 4), H(-5.8, 9), H(-3.6, 9.4), H(-3, 5)]); }); }
  // The near arm, and whatever is in the hand.
  if (act === 'cross') { limb(far, [w + 1.4, sh - 10], [-2, sh - 9 + (m ? 1 : 0)], true); limb(near, [-w - 1.4, sh - 10], [4.6, sh - 11 + (m ? 1 : 0)], false); }
  else if (act === 'hips') limb(near, [-w - 6 + (m ? 1 : 0), sh - 9], [-wa - 0.4, sh - 19], false);
  else if (act === 'pockets') limb(near, [-w - 1.6, sh - 12], [-wa + 1, sh - 21], false);
  else if (act === 'rail') { limb(far, [w + 1, sh - 13], [4, sh - 17], true); limb(near, [-w - 0.6, sh - 13], [-3 + (m ? 1 : 0), sh - 18], false); }
  else if (act === 'cup') { const c = m ? [5, sh + 3] : [5, sh - 7]; g.group(INK, () => g.form(PALE[1], [[c[0] - 2.4, c[1] + 5], [c[0] + 2.4, c[1] + 5], [c[0] + 1.8, c[1] - 1], [c[0] - 1.8, c[1] - 1]], { curve: false })); limb(near, [-w + 0.4, sh - 13], c, false); }
  else if (act === 'camera' || act === 'glasses') { const c = m || act === 'camera' ? H(4.4, 7) : [5, sh - 6]; limb(far, [w + 2, sh - 9], [c[0] + 2.6, c[1] - 2.6], true); g.group(INK, () => { if (act === 'camera') { g.form(D[0], [[c[0] - 4, c[1] + 2.4], [c[0] + 4, c[1] + 2.4], [c[0] + 4, c[1] - 2.4], [c[0] - 4, c[1] - 2.4]], { curve: false }); g.ball(PALE, [c[0] + 3, c[1]], 1.7); } else for (const x of [-2, 2]) g.ball(HB, [c[0] + x, c[1]], 1.8); }); limb(near, [-w + 1, sh - 12], [c[0] - 4, c[1] - 3], false); }
  else if (act === 'shout') { limb(far, [w + 3, sh - 6], H(7, 2), true); limb(near, [-w + 1, sh - 11], H(-0.6, 0.6), false); }
  else if (act === 'both') limb(near, [-w - 5, sh + 6], [-w - 2, sh + 19], false); else if (act === 'fist') limb(near, [-w - 4, sh + 7], [-w + 0.6, sh + 20], false);
  else if (act === 'clap') { limb(far, [w + 3.4, sh - 10], [7, sh - 3], true); limb(near, [-w + 0.4, sh - 13], [4, sh - 4], false); }
  return g.trim();
}
const cache = new Map();
export function bystander(who, pose) {
  const k = who * 3 + pose;
  if (!cache.has(k)) cache.set(k, drawPerson(PEOPLE[who], pose));
  return cache.get(k);
}
