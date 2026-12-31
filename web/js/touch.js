// On-screen controls for phones and tablets, and taps on the picture for touch and mouse alike.
import { text } from './font.js';

export const TOUCH_NAMES = { lp: 'LP', hp: 'HP', lk: 'LK', hk: 'HK', throw: 'THROW', block: 'BLOCK', left: 'LEFT', right: 'RIGHT', up: 'JUMP', down: 'DUCK' };
const FACE = { lp: '#f8e030', hp: '#f89018', lk: '#60b0f0', hk: '#2860d8', throw: '#e02020', block: '#30c048', menu: '#606880', full: '#606880' };
const GRID = ['lp', 'hp', 'throw', 'lk', 'hk', 'block'];

// layout places the picture and, if wanted, the controls beside it or, on an upright phone, below
// it. pad is what the device keeps for its notch and bars: top, right, bottom, left.
export function layout(w, h, pad = [0, 0, 0, 0], controls = false) {
  const [t, r, b, l] = pad, iw = w - l - r, ih = h - t - b;
  const fit = (mw, mh) => { const sw = Math.max(1, Math.min(mw, (mh * 4) / 3)); return [sw, sw * 0.75]; };
  if (!controls) { const [sw, sh] = fit(iw, ih); return { screen: { x: l + (iw - sw) / 2, y: t + (ih - sh) / 2, w: sw, h: sh }, stick: null, buttons: [] }; }
  const buttons = [], add = (id, x, y, radius) => buttons.push({ id, x, y, r: radius });
  if (iw > ih) {
    const [sw, sh] = fit(iw - 2 * Math.max(116, iw * 0.17), ih), side = (iw - sw) / 2, size = Math.min(side * 0.22, ih * 0.125, 46), low = t + ih * 0.6;
    GRID.forEach((id, i) => add(id, l + iw - side + side * [0.26, 0.74][[0, 1, 0, 0, 1, 1][i]], low + ([0, 0, 2, 1, 1, 2][i] - 1) * size * 2.3, size));
    add('menu', l + side / 2, t + 26, 20); add('full', l + iw - side / 2, t + 26, 20);
    return { screen: { x: l + side, y: t + (ih - sh) / 2, w: sw, h: sh }, stick: { x: l + side / 2, y: low, r: Math.min(side * 0.44, ih * 0.27, 90) }, buttons };
  }
  const [sw, sh] = fit(iw, ih - 230), top = t + sh, rest = ih - sh, size = Math.min(iw * 0.077, rest * 0.15, 46), mid = top + 26 + (rest - 26) * 0.52;
  GRID.forEach((id, i) => add(id, l + iw - size * 1.35 - (2 - (i % 3)) * size * 2.2, mid + (i < 3 ? -1 : 1) * size * 1.2, size));
  add('menu', l + 34, top + 28, 20); add('full', l + iw - 34, top + 28, 20);
  return { screen: { x: l + (iw - sw) / 2, y: t, w: sw, h: sh }, stick: { x: l + iw * 0.235, y: mid, r: Math.min(iw * 0.19, rest * 0.28, 90) }, buttons };
}

// directions turns a thumb's place on the stick into actions: eight ways, and none in the middle.
export function directions(dx, dy, r) {
  const d = Math.hypot(dx, dy), out = [];
  if (d < r * 0.22) return out;
  if (Math.abs(dx) > d * 0.38) out.push(dx < 0 ? 'left' : 'right');
  if (Math.abs(dy) > d * 0.5) out.push(dy < 0 ? 'up' : 'down'); // walking must not jump by accident
  return out;
}

export class Touch {
  // app has input, tube, tap(x, y) in pixels of the picture, and full(), which toggles full screen.
  constructor(app, canvas) {
    Object.assign(this, { app, canvas });
    this.on = matchMedia('(hover: none) and (pointer: coarse)').matches; // nothing but fingers
    if (this.on) app.input.device = 'touch';
    this.fingers = new Map(); // pointer id -> 'stick', a button's id, or where the picture was touched
    this.glow = null;         // the action that a lesson asks for
    this.drawn = '';
    app.input.onDevice = (d) => { if ((d === 'touch') !== this.on) { this.on = d === 'touch'; this.place(); } };
    addEventListener('pointerdown', (e) => this.#start(e));
    addEventListener('pointermove', (e) => this.#move(e));
    addEventListener('pointerup', (e) => this.#end(e, true));
    addEventListener('pointercancel', (e) => this.#end(e, false));
    addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); }); // from a long press
    this.place();
  }

  place() {
    const css = getComputedStyle(document.body), pad = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(css[`padding${s}`]) || 0), { canvas } = this;
    this.at = layout(innerWidth, innerHeight, pad, this.on);
    if (!document.fullscreenEnabled) this.at.buttons = this.at.buttons.filter((b) => b.id !== 'full'); // iPhones
    this.app.tube.place(this.at.screen);
    this.k = Math.min(devicePixelRatio || 1, 3);
    canvas.hidden = !this.on;
    canvas.width = innerWidth * this.k; canvas.height = innerHeight * this.k;
    this.drawn = '';
  }

  get upright() { return innerHeight > innerWidth; }

  #hit(x, y, reach) {
    const { stick, buttons } = this.at;
    if (!stick || !this.on) return null;
    if (Math.hypot(x - stick.x, y - stick.y) < stick.r * 1.35) return 'stick';
    let best = null, far = reach;
    for (const b of buttons) { const d = Math.hypot(x - b.x, y - b.y) / b.r; if (d < far) { far = d; best = b.id; } }
    return best;
  }

  #start(e) {
    const { input } = this.app, finger = e.pointerType !== 'mouse';
    input.anyKey();
    if (!finger && e.button !== 0) return;
    const on = this.#hit(e.clientX, e.clientY, 1.25);
    const { screen: s } = this.at, x = ((e.clientX - s.x) / s.w) * 384, y = ((e.clientY - s.y) / s.h) * 224;
    if (on) this.fingers.set(e.pointerId, { on, x: e.clientX, y: e.clientY });
    else if (x >= 0 && x < 384 && y >= 0 && y < 224) this.fingers.set(e.pointerId, { tap: [x, y], x: e.clientX, y: e.clientY });
    if (on === 'menu') input.press('escape');
    if (finger) input.use('touch'); // may move everything, so the place was read first
    this.#send();
  }
  #move(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f || f.tap) return;
    f.x = e.clientX; f.y = e.clientY;
    if (f.on !== 'stick' && f.on !== 'menu' && f.on !== 'full') { // a thumb may slide from one button to the next
      const to = this.#hit(f.x, f.y, 1);
      if (to && !['stick', 'menu', 'full'].includes(to)) f.on = to;
    }
    this.#send();
  }
  #end(e, meant) {
    const f = this.fingers.get(e.pointerId);
    this.fingers.delete(e.pointerId);
    this.#send();
    if (!f || !meant) return;
    this.app.input.anyKey(); // sound may start only when a finger is lifted
    if (f.on === 'full') this.app.full();
    if (f.tap && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 24) this.app.tap(...f.tap);
  }
  #send() {
    const held = new Set(), { stick } = this.at;
    for (const f of this.fingers.values()) {
      if (f.on === 'stick' && stick) for (const a of directions(f.x - stick.x, f.y - stick.y, stick.r)) held.add(a);
      else if (f.on && f.on !== 'menu' && f.on !== 'full' && f.on !== 'stick') held.add(f.on);
    }
    this.app.input.touch(held);
  }
  release() { this.fingers.clear(); }

  // draw is called with every picture but works only when something changed.
  draw(t) {
    if (!this.on) return;
    const { held } = this.app.input, glow = this.glow && t & 16 ? this.glow : null, state = `${[...held].join()} ${glow}`;
    if (state === this.drawn) return;
    this.drawn = state;
    const g = this.canvas.getContext('2d'), { k } = this, { stick, buttons } = this.at;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.setTransform(k, 0, 0, k, 0, 0);
    const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const word = (str, x, y, size, c) => { g.fillStyle = c; text({ plot: (px, py) => g.fillRect(x + (px - str.length * 4) * size, y + (py - 3.5) * size, size * 1.04, size * 1.04) }, str, 0, 0, 0); };
    const lit = glow && ['left', 'right', 'up', 'down'].includes(glow);
    disc(stick.x, stick.y, stick.r, lit ? '#f8e030' : '#383848'); disc(stick.x, stick.y, stick.r - 3, '#101848');
    const n = Number(held.has('right')) - Number(held.has('left')), m = Number(held.has('down')) - Number(held.has('up'));
    for (const [a, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
      const x = stick.x + dx * stick.r * 0.76, y = stick.y + dy * stick.r * 0.76, q = stick.r * 0.12;
      g.fillStyle = held.has(a) || glow === a ? '#f8e030' : '#606880'; g.beginPath(); g.moveTo(x + dx * q, y + dy * q); g.lineTo(x - dx * q + dy * q, y - dy * q + dx * q); g.lineTo(x - dx * q - dy * q, y - dy * q - dx * q); g.fill();
    }
    disc(stick.x + n * stick.r * 0.3, stick.y + m * stick.r * 0.3, stick.r * 0.42, '#080410'); disc(stick.x + n * stick.r * 0.3, stick.y + m * stick.r * 0.3 - 2, stick.r * 0.4, '#e02020');
    for (const b of buttons) {
      const small = b.id === 'menu' || b.id === 'full', down = held.has(b.id), str = small ? b.id : TOUCH_NAMES[b.id];
      if (small) { word(str.toUpperCase(), b.x, b.y, 1.5, '#a0a0b0'); continue; }
      disc(b.x, b.y + 3, b.r, glow === b.id ? '#f8f8f8' : '#080410'); disc(b.x, b.y + 3, b.r - 2, '#383848'); disc(b.x, b.y + (down ? 3 : -1), b.r - 3, down ? '#f8f8f8' : FACE[b.id]);
      word(str, b.x, b.y + (down ? 3 : -1), Math.min(b.r / 12, (b.r * 1.7) / (str.length * 8)), '#080410');
    }
  }
}
