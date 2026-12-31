// The poses of those who fight with bare hands. A fighter takes them all and replaces what is
// their own: a stance, a way to punch or kick, a victory, and a manner: how they breathe and walk.
import { stand } from './body.js';

const TURN = 2 * Math.PI;
// nudge moves the points of a pose by those of another.
const nudge = (p, by) => { const out = { ...p }; for (const [k, d] of Object.entries(by)) out[k] = Array.isArray(d) ? d.map((v, i) => (p[k]?.[i] ?? 0) + v) : d; return out; };

export function striker(build, stance, own = {}, manner = {}) {
  const S = { hip: [-2, 43], sh: [1, 67], head: [0, 0], hL: [17, 65], hR: [9, 60], fL: [14, 0, 0], fR: [-15, 0, 0], tw: 0.35, face: 'set', ...stance };
  const P = (o) => ({ ...S, ...o });
  const out = {
    stance: S,
    crouch: P({ hip: [-6, 20], sh: [1, 42], head: [2, -1], hL: [17, 40], hR: [9, 35], fL: [15, 0, 0], fR: [-15, 0, 0] }),
    block: P({ hip: [-5, 42], sh: [-4, 65], head: [0, -1, -6], tw: 0.55, hL: [11, 77], hR: [9, 68], fL: [12, 0, 0], fR: [-17, 0, 0] }),
    blockLow: P({ hip: [-7, 20], sh: [-3, 41], head: [0, -1, -6], tw: 0.55, hL: [13, 50], hR: [11, 40], fL: [13, 0, 0], fR: [-16, 0, 0] }),

    rise: P({ hip: [0, 46], sh: [4, 70], hL: [15, 80], hR: [-19, 54], fL: [9, 15, -30], fR: [-9, 6, -50] }),
    peak: P({ hip: [-2, 48], sh: [5, 69], head: [0, 0, -8], hL: [21, 66], hR: [-20, 55], fL: [12, 25, -20], fR: [-14, 22, -50] }),
    fall: P({ hip: [-1, 47], sh: [3, 71], hL: [20, 80], hR: [-12, 78], fL: [9, 7, -18], fR: [-12, 11, -40] }),
    land: P({ hip: [-4, 28], sh: [3, 50], head: [2, -1, -6], hL: [19, 42], hR: [-17, 35] }),

    lp0: P({ hip: [-4, 42], sh: [-2, 66], hL: [8, 63], hR: [6, 60], tw: 0.2 }),
    lp1: P({ hip: [2, 42], sh: [7, 65], head: [1, -1], hL: [46, 68], hR: [6, 61], fL: [18, 0, 0], tw: 0.75, face: 'yell' }),
    lp2: P({ hip: [0, 42], sh: [3, 66], hL: [27, 66], hR: [7, 60], tw: 0.5 }),

    hp0: P({ hip: [-6, 40], sh: [-6, 64], head: [2, 0, 4], hL: [13, 65], hR: [-18, 52], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0 }),
    hp1: P({ hip: [-1, 40], sh: [1, 64], hL: [15, 62], hR: [2, 64], fL: [18, 0, 0], fR: [-18, 0, 0], tw: 0.4 }),
    hp2: P({ hip: [8, 37], sh: [16, 59], head: [3, 3, -1], hL: [10, 52], hR: [55, 62], fL: [28, 0, 0], fR: [-18, 0, 0], tw: 1, eR: -1, face: 'yell', front: 'R' }),
    hp3: P({ hip: [5, 38], sh: [12, 60], head: [2, 3, 0], hL: [12, 54], hR: [42, 59], fL: [26, 0, 0], fR: [-17, 0, 0], tw: 0.9, front: 'R' }),
    hp4: P({ hip: [0, 41], sh: [5, 64], hL: [17, 62], hR: [18, 58], fL: [20, 0, 0], fR: [-16, 0, 0], tw: 0.6 }),

    lk0: P({ hip: [-4, 40], sh: [-4, 63], hL: [12, 64], hR: [-2, 56], fL: [12, 12, -10], fR: [-13, 0, 0], tw: 0.2 }),
    lk1: P({ hip: [4, 33], sh: [-5, 53], head: [1, 0, 6], hL: [9, 58], hR: [-14, 45], fL: [43, 3, 12], fR: [-8, 0, 0], tw: 0, face: 'yell' }),
    lk2: P({ hip: [-1, 38], sh: [-3, 60], hL: [12, 62], hR: [-6, 52], fL: [24, 5, 6], fR: [-12, 0, 0], tw: 0.1 }),

    hk0: P({ hip: [-4, 43], sh: [-8, 66], head: [1, 0, 4], hL: [8, 68], hR: [-10, 58], fL: [6, 18, -30], fR: [-11, 0, 0], tw: 0.1 }),
    hk1: P({ hip: [2, 45], sh: [-6, 67], hL: [8, 70], hR: [-14, 58], fL: [24, 40, 40], fR: [-6, 0, 0], tw: 0.2 }),
    hk2: P({ hip: [10, 45], sh: [-6, 61], head: [2, 0, 10], hL: [6, 66], hR: [-22, 48], fL: [55, 42, 76], fR: [2, 0, 0], tw: 0, face: 'yell', swoosh: ['L', 66] }),
    hk3: P({ hip: [6, 44], sh: [-4, 63], hL: [8, 64], hR: [-18, 50], fL: [38, 28, 40], fR: [-1, 0, 0], tw: 0 }),
    hk4: P({ hip: [1, 42], sh: [-2, 65], hL: [13, 63], hR: [-6, 54], fL: [22, 6, 14], fR: [-10, 0, 0], tw: 0.2 }),

    alk: P({ hip: [0, 38], sh: [-4, 61], head: [1, 0, 4], hL: [11, 68], hR: [-16, 58], fL: [41, 5, -4], fR: [2, 18, -30], face: 'yell' }),
    ahk0: P({ hip: [0, 45], sh: [-2, 68], hL: [13, 72], hR: [-14, 64], fL: [18, 28, 20], fR: [-8, 18, -40] }),
    ahk: P({ hip: [6, 43], sh: [-7, 62], head: [1, 0, 6], hL: [6, 72], hR: [-24, 62], fL: [54, 34, 60], fR: [6, 18, -50], tw: 0, face: 'yell', swoosh: ['L', 58] }),

    th0: P({ hip: [-2, 42], sh: [2, 65], hL: [21, 68], hR: [14, 58], tw: 0.5 }),
    th1: P({ hip: [4, 40], sh: [9, 63], head: [1, -1, -4], hL: [32, 62], hR: [27, 50], fL: [22, 0, 0], tw: 0.8, face: 'yell' }),
    hold: P({ hip: [0, 41], sh: [-1, 64], hL: [24, 64], hR: [20, 52], fL: [18, 0, 0], tw: 0.6, face: 'yell' }),
    toss: P({ hip: [6, 36], sh: [13, 57], head: [2, -2, -10], hL: [36, 42], hR: [29, 34], fL: [26, 0, 0], fR: [-19, 0, 0], tw: 0.8, face: 'yell' }),

    hurt: P({ hip: [-6, 42], sh: [-13, 62], head: [-1, -1, 22], hL: [6, 58], hR: [-28, 52], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0, face: 'hurt' }),
    hurt2: P({ hip: [-5, 42], sh: [-9, 64], head: [0, -1, 12], hL: [9, 60], hR: [-18, 52], fL: [13, 0, 0], fR: [-17, 0, 0], tw: 0, face: 'hurt' }),
    gut: P({ hip: [-9, 39], sh: [2, 58], head: [3, -3, -26], hL: [8, 43], hR: [2, 41], fL: [13, 0, 0], fR: [-18, 0, 0], tw: 0.6, face: 'hurt' }),
    blocked: P({ hip: [-9, 41], sh: [-10, 63], head: [0, -1, -4], tw: 0.55, hL: [6, 76], hR: [4, 67], fL: [11, 0, 0], fR: [-20, 0, 0] }),
    grabbed: P({ hip: [-3, 43], sh: [-9, 64], head: [0, 0, 14], hL: [8, 78], hR: [-24, 76], fL: [10, 8, -30], fR: [-10, 9, -40], tw: 0, face: 'hurt' }),
    tumble: P({ hip: [-2, 42], sh: [-8, 64], head: [-1, -1, 20], hL: [14, 78], hR: [-24, 76], fL: [20, 14, 10], fR: [2, 5, -20], tw: 0, face: 'hurt', spin: [62, 0, 38] }),
    down: P({ hip: [-2, 42], sh: [-3, 66], head: [0, 0, 0], hL: [14, 54], hR: [2, 50], fL: [5, 0, -35], fR: [-3, 5, -35], tw: 0.7, face: 'out', spin: [90, 0, 0], shift: [42, 12] }),
    kneel: P({ hip: [-8, 22], sh: [2, 43], head: [3, -3, -20], hL: [16, 22], hR: [4, 18], fL: [13, 0, 0], fR: [-22, 8, -40], face: 'out' }),

    win0: P({ hip: [0, 45], sh: [0, 69], hL: [12, 48], eL: 1, hR: [-12, 48], eR: -1, fL: [8, 0, 0], fR: [-8, 0, 0], tw: 0.1, face: 'smile' }),
    win1: P({ hip: [0, 45], sh: [0, 69], head: [0, 0, 5], hL: [20, 92], hR: [-12, 48], eL: 1, eR: -1, fL: [9, 0, 0], fR: [-9, 0, 0], tw: 0.1, face: 'smile' }),
    intro0: P({ hip: [0, 45], sh: [1, 69], hL: [12, 49], eL: 1, hR: [-11, 49], eR: -1, fL: [8, 0, 0], fR: [-8, 0, 0], tw: 0.2, face: 'smile' }),
    intro1: P({ hip: [-1, 44], sh: [1, 68], hL: [16, 60], hR: [4, 55], fL: [11, 0, 0], fR: [-11, 0, 0] }),
  };
  for (const [k, o] of Object.entries(own)) out[k] = { ...(out[k] ?? S), ...o };
  return stand(cycles(upright(tall(out), 44, 51), manner), build);
}

// tall lets whoever stands and guards do so on nearly straight legs, with the hips at a height of
// to, as people do. Lunges, kicks and falls stay low. A hand that strikes or holds stays where it is.
const STANDING = /^(stance|block|blocked|lp\d|hp0|hp4|lk0|hk0|hk4|th0|hold|hurt2?|intro1|fig\d)$/;
export function tall(out, to = 48.5, most = 5.5, names = STANDING) {
  for (const [k, p] of Object.entries(out)) if (names.test(k)) { const d = Math.max(0, Math.min(most, to - p.hip[1])), up = (q) => [q[0], q[1] + d, ...q.slice(2)], held = k === 'lp1' || k === 'hold'; out[k] = { ...p, hip: up(p.hip), sh: up(p.sh), hL: held ? p.hL : up(p.hL), hR: k === 'hold' ? p.hR : up(p.hR) }; }
  return out;
}

// upright straightens the legs of whoever stands at ease, from hips at a height of from, to to.
export function upright(out, from, to) {
  for (const [k, p] of Object.entries(out)) if (/^(win|intro0|fig)/.test(k) && p.hip[1] >= from && !p.fL[1] && !p.fR[1]) { const d = to - p.hip[1], up = (q) => [q[0], q[1] + d, ...q.slice(2)]; out[k] = { ...p, hip: up(p.hip), sh: up(p.sh), hL: up(p.hL), hR: up(p.hR) }; }
  return out;
}

// cycles adds the loops of eight that are easier to compute than to pose. idle(a, sin, cos) says how
// far the points of the stance are moved at each phase of a breath. A walk has a stride, a lift of
// the feet, a bounce of the body, a sway of hips and shoulders, and a lean.
const breathe = (a, s, c) => ({ hip: [0, s * 0.5 - 0.3], sh: [0, s * 1.3 - 0.5], hL: [c * 0.6, s * 1.6], hR: [-c * 0.5, s * 1.2] });
export function cycles(out, { idle = breathe, stride = 10, lift = 7, bounce = 1.8, sway = 0, roll = 0, lean = 1, swing = 0.15, walk = {} } = {}) {
  const S = out.stance;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * TURN, s = Math.sin(t), c = Math.cos(t);
    out[`idle${i}`] = nudge(S, idle(t, s, c));
    const step = (u) => [Math.cos(u) * stride, Math.max(0, -Math.sin(u)) * lift], [lx, ly] = step(t), [rx, ry] = step(t + Math.PI), bob = Math.abs(s) * bounce, W = { ...S, ...walk };
    out[`walk${i}`] = { ...W, hip: [W.hip[0] + 2 + c * sway, W.hip[1] - 0.6 + bob], sh: [W.sh[0] + 2 + lean - c * roll, W.sh[1] - 0.6 + bob], hL: [W.hL[0] + 2 - lx * swing, W.hL[1] - 1 + bob], hR: [W.hR[0] + 2 - rx * swing, W.hR[1] + bob], fL: [W.fL[0] - 4 + lx, ly, ly * -2.4], fR: [W.fR[0] + 4 + rx, ry, ry * -4] };
  }
  return out;
}
