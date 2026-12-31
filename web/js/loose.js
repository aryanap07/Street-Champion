// Hair and cloth. Whatever hangs loose from a fighter is not drawn into the poses: it is a chain of
// points with weight, pulled along by the pose, by gravity and by the wind, and drawn anew for
// every frame at the place the pose leaves for it (Plate.loose). It is only for show: the rules
// know nothing of it.
import { Plate, ZOOM, frame } from './art/rig.js';

const NEAR = 60, FAST = 7, CARRY = 0.62, SWAY = 3.4; // a longer way than NEAR in one tick is a jump cut; top speed of a point
const cos = (a) => Math.cos(a * 0.0174533), sin = (a) => Math.sin(a * 0.0174533);
const at = (v, i) => (Array.isArray(v) ? v[Math.min(v.length - 1, i)] : v);
let plate = null; // one drawing board serves all

// A breeze comes and goes. blow is its mean strength; t counts ticks.
export const breeze = (blow, t) => blow * (0.75 + 0.6 * Math.sin(t * 0.021) + 0.45 * Math.sin(t * 0.053 + 1.3) + 0.25 * Math.sin(t * 0.131));

// A chain is {at, n, len, rest, k, g, drag, wind}: where it hangs in its frame, the number and
// length of its links, the way each link wants to point, how strongly it wants to, its weight, how
// much of its speed a point keeps, and how much wind it catches.
export class Loose {
  constructor(spec) {
    this.spec = spec; this.t = 0; this.drawn = {};
    this.chains = {};
    for (const [id, part] of Object.entries(spec)) this.chains[id] = part.chains.map(() => null);
  }
  // step moves everything on by one tick. x and y are where the fighter stands, in pixels.
  step(sprite, x, y, facing, wind = 0) {
    this.t++;
    for (const p of sprite.parts ?? []) if (p.id) {
      const f = frame(p.at, p.a, p.k), { chains } = this.spec[p.id];
      chains.forEach((c, i) => { this.chains[p.id][i] = this.#chain(c, this.chains[p.id][i], f, p.a, p.k, x, y, facing, wind, i); });
    }
  }
  #chain(c, q, f, a, size, x, y, facing, wind, phase) {
    const [lx, ly] = f(...c.at), X = x + lx * facing, Y = y + ly, dir = (i) => at(c.rest, i) + a, link = (i) => at(c.len, i) * size;
    if (!q || Math.abs(q.x[0] - X) + Math.abs(q.y[0] - Y) > NEAR) { // hang it up afresh
      const fresh = { x: [X], y: [Y], px: [X], py: [Y] };
      for (let i = 1; i <= c.n; i++) { fresh.x[i] = fresh.px[i] = fresh.x[i - 1] + cos(dir(i - 1)) * link(i - 1) * facing; fresh.y[i] = fresh.py[i] = fresh.y[i - 1] + sin(dir(i - 1)) * link(i - 1); }
      return fresh;
    }
    const mx = X - q.x[0], my = Y - q.y[0];
    for (let i = 1; i <= c.n; i++) { const w = CARRY * (1 - (0.45 * i) / c.n); q.x[i] += mx * w; q.px[i] += mx * w; q.y[i] += my * w; q.py[i] += my * w; } // most of it comes along at once
    q.x[0] = X; q.y[0] = Y;
    const { drag = 0.9, g = 0.2 } = c, gust = breeze(wind, this.t + phase * 17) * (c.wind ?? 1), limit = (v) => Math.max(-FAST, Math.min(FAST, v));
    for (let i = 1; i <= c.n; i++) {
      const vx = limit((q.x[i] - q.px[i]) * drag), vy = limit((q.y[i] - q.py[i]) * drag), len = link(i - 1), d = dir(i - 1), k = at(c.k, i - 1), was = [q.x[i], q.y[i]];
      let nx = was[0] + vx + gust * (0.6 + 0.4 * Math.sin(this.t * 0.17 - i * 0.9)), ny = was[1] + vy - g + gust * 0.25 * Math.sin(this.t * 0.11 - i * 1.3);
      nx += (q.x[i - 1] + cos(d) * len * facing - nx) * k; ny += (q.y[i - 1] + sin(d) * len - ny) * k;
      const dx = nx - q.x[i - 1], dy = ny - q.y[i - 1], l = Math.hypot(dx, dy) || 1;
      nx = q.x[i - 1] + (dx / l) * len; ny = q.y[i - 1] + (dy / l) * len;
      [q.px[i], q.py[i]] = was;
      if (ny < 1.2) { ny = 1.2; q.px[i] = nx - (nx - was[0]) * 0.4; } // the ground
      q.x[i] = nx; q.y[i] = ny;
    }
    return q;
  }
  // draw puts the fighter on the screen, layer by layer. y is the screen line of their feet.
  draw(v, sprite, x, y, bank, opts) {
    if (!sprite.parts) { v.sprite(sprite, x, y, bank, opts); return; }
    sprite.parts.forEach((p, i) => {
      if (p.img) { v.sprite(p.img, x, y, bank, opts); return; }
      // In the same pose a picture serves for two ticks, and the parts take turns: that halves the work.
      const had = this.drawn[p.id], facing = this.from[2];
      if (had?.of !== p || had.facing !== facing || (this.t !== had.t && (this.t + i) & 1)) this.drawn[p.id] = { of: p, facing, t: this.t, img: this.image(p) };
      v.sprite(this.drawn[p.id].img, x, y, bank, opts);
    });
  }
  // image draws one loose part as it hangs now, in the fighter's own coordinates.
  image(p) {
    plate ??= new Plate(...[260, 220, 130, 180].map((n) => Math.ceil(n * ZOOM)), ZOOM, 3, true);
    const part = this.spec[p.id], f = frame(p.at, p.a, p.k), chains = this.chains[p.id], [ox, oy, facing] = this.from;
    const pts = part.chains.map((c, i) => { const q = chains[i]; return q.x.map((X, k) => [(X - ox) * facing, q.y[k] - oy]); });
    // sway: how far the tip of each chain is from where it would rest
    const sway = part.chains.map((c, i) => { let [x, y] = f(...c.at); for (let k = 0; k < c.n; k++) { x += cos(at(c.rest, k) + p.a) * at(c.len, k) * p.k; y += sin(at(c.rest, k) + p.a) * at(c.len, k) * p.k; } const e = pts[i][c.n], dx = e[0] - x, dy = e[1] - y, l = Math.hypot(dx, dy), m = l > SWAY ? SWAY / l : 1; return [dx * m, dy * m]; });
    part.draw(plate, f, { pts, sway, at: p.pts });
    return plate.take();
  }
}

// A Figure is a fighter on the screen with all that hangs from them. show is called once per tick.
// x and y are on the screen, up and world in units of the rules.
export class Figure {
  // on returns the figure that stands at one place of a screen, and a new one if somebody else stands there.
  static on(screen, place, char, fighter) {
    const all = (screen.figures ??= {});
    return all[place]?.char === char ? all[place] : (all[place] = new Figure(char, fighter));
  }
  constructor(char, fighter) { this.char = char; this.loose = new Loose(fighter.LOOSE ?? {}); this.ready = false; }
  show(v, sprite, x, y, bank, { up = 0, still = false, wind = 0, world = x, ...opts } = {}) {
    const facing = opts.flip ? -1 : 1, { loose } = this;
    if (!this.ready) { for (let i = 0; i < 40; i++) loose.step(sprite, world, up, facing, wind); this.ready = true; }
    else if (!still || loose.from[2] !== facing) loose.step(sprite, world, up, facing, wind);
    loose.from = [world, up, facing];
    loose.draw(v, sprite, x, y - Math.round(up * ZOOM), bank, opts);
  }
}
