// Keyboard and gamepad. Presses are queued, so a tap shorter than a frame still counts, and a
// repeated press is separated by an empty frame because the simulation starts moves on change.
import { BTN, MOVE } from './sim.js';
import { TOUCH_NAMES } from './touch.js';

export const ACTIONS = ['left', 'right', 'up', 'down', 'lp', 'hp', 'lk', 'hk', 'throw', 'block'];
export const ACTION_NAMES = {
  left: 'LEFT', right: 'RIGHT', up: 'JUMP', down: 'CROUCH', lp: 'LIGHT PUNCH', hp: 'HEAVY PUNCH',
  lk: 'LIGHT KICK', hk: 'HEAVY KICK', throw: 'THROW', block: 'BLOCK',
};
export const PRESETS = {
  A: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lp: 'KeyU', hp: 'KeyI', lk: 'KeyJ', hk: 'KeyK', throw: 'KeyL', block: 'Space' },
  B: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', lp: 'KeyA', hp: 'KeyS', lk: 'KeyZ', hk: 'KeyX', throw: 'KeyC', block: 'Space' },
};
const BUTTONS = { left: BTN.LEFT, right: BTN.RIGHT, up: BTN.UP, down: BTN.DOWN, block: BTN.BLOCK };
const MOVES = { lp: MOVE.LP, hp: MOVE.HP, lk: MOVE.LK, hk: MOVE.HK, throw: MOVE.THROW };
// Standard mapping: face buttons, shoulders and triggers.
const PAD = { lp: [2], hp: [3], lk: [0], hk: [1], throw: [4, 6], block: [5, 7], up: [12], down: [13], left: [14], right: [15] };
const RESERVED = new Set(['Enter', 'NumpadEnter', 'Escape', 'Backspace', 'F2', 'F4', 'F5', 'F11', 'F12', 'Tab', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']);

// keyLabel names a key in at most 7 letters that the small typeface has.
const LABELS = {
  ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN', ShiftLeft: 'L.SHIFT', ShiftRight: 'R.SHIFT', CapsLock: 'CAPS',
  Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=', Quote: "'", Backquote: 'B.QUOTE', Backslash: 'B.SLASH',
  BracketLeft: 'L.BRKT', BracketRight: 'R.BRKT', IntlBackslash: 'INTL', PageUp: 'PG UP', PageDown: 'PG DN', ContextMenu: 'MENU',
  NumpadAdd: 'PAD +', NumpadSubtract: 'PAD -', NumpadMultiply: 'PAD *', NumpadDivide: 'PAD /', NumpadDecimal: 'PAD .',
};
export function keyLabel(code) {
  return LABELS[code] ?? (code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'PAD ').toUpperCase().replace(/[^A-Z0-9 .]/g, '').slice(0, 7) || '?');
}

// actionNames says how to do each action on the device in use.
const PAD_NAMES = { lp: 'X', hp: 'Y', lk: 'A', hk: 'B', throw: 'L', block: 'R', left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN' };
export function actionNames(input) {
  if (input.device === 'touch') return TOUCH_NAMES;
  return input.device === 'pad' ? PAD_NAMES : Object.fromEntries(ACTIONS.map((a) => [a, keyLabel(input.keys[a])]));
}

export class Input {
  constructor(keys = PRESETS.A) {
    this.keys = { ...keys };
    this.down = new Set();     // key codes
    this.held = new Set();     // actions, keyboard and pad together
    this.padHeld = new Set();
    this.touchHeld = new Set();
    this.device = 'keys';      // the one used last: keys, pad or touch
    this.onDevice = () => {};
    this.padStart = false;
    this.queue = [];           // presses not yet sent
    this.sent = 0;             // last move sampled
    this.menu = [];            // menu events: up down left right ok back start, and escape,
                               // which is 'back' from the key that is never a fighting key
    this.capture = null;       // receives the next key code while keys are being set
    this.typing = null;        // receives characters, and null for backspace, while a name is typed
    this.anyKey = () => {};
  }

  attach(target) {
    target.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const known = this.keyDown(e.code, e.repeat, e.key);
      if (known) e.preventDefault();
    });
    target.addEventListener('keyup', (e) => this.keyUp(e.code));
    target.addEventListener('blur', () => this.releaseAll());
  }

  use(device) { if (device !== this.device) { this.device = device; this.onDevice(device); } }

  keyDown(code, repeat = false, key = '') {
    if (!repeat) this.use('keys');
    if (this.typing) return this.#type(code, repeat, key);
    if (this.capture && !repeat) {
      if (code === 'Escape') { this.capture(null); return true; }
      if (RESERVED.has(code)) return false;
      this.capture(code);
      return true;
    }
    const action = ACTIONS.find((a) => this.keys[a] === code);
    if (repeat) return Boolean(action) || code.startsWith('Arrow') || code === 'Space';
    this.anyKey();
    this.down.add(code);
    if (code === 'Enter' || code === 'NumpadEnter') this.menu.push('start');
    else if (code === 'Escape' || code === 'Backspace') this.menu.push('escape');
    else if (code.startsWith('Arrow')) this.menu.push(code.slice(5).toLowerCase());
    else if (action) this.#menuFor(action);
    if (action) this.#press(action);
    return Boolean(action) || code.startsWith('Arrow') || code.endsWith('Enter') || code === 'Space' || code === 'Escape';
  }

  // Letters are not fighting keys here. Enter is told apart from the gamepad's start.
  #type(code, repeat, key) {
    const letter = key.length === 1, arrow = code.startsWith('Arrow'), enter = code.endsWith('Enter');
    if (!letter && !arrow && !enter && code !== 'Backspace' && code !== 'Escape') return false;
    this.anyKey();
    if (letter) this.typing(key);
    else if (code === 'Backspace') this.typing(null);
    else if (arrow) this.menu.push(code.slice(5).toLowerCase());
    else if (!repeat) this.menu.push(enter ? 'enter' : 'escape');
    return true;
  }

  keyUp(code) { this.down.delete(code); this.#rebuild(); }

  releaseAll() { this.down.clear(); this.padHeld.clear(); this.touchHeld.clear(); this.queue.length = 0; this.#rebuild(); }

  #menuFor(action) {
    if (['left', 'right', 'up', 'down'].includes(action)) this.menu.push(action);
    else if (action === 'throw') this.menu.push('back');
    else this.menu.push('ok');
  }

  #press(action) {
    this.held.add(action);
    if (MOVES[action]) { this.queue.push(MOVES[action]); if (this.queue.length > 3) this.queue.shift(); }
  }

  #rebuild() {
    this.held = new Set([...this.padHeld, ...this.touchHeld]);
    for (const a of ACTIONS) if (this.down.has(this.keys[a])) this.held.add(a);
  }

  // pollPads reads gamepads once per drawn frame.
  pollPads(pads) {
    const now = new Set();
    let start = false;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      for (const a of ACTIONS) if (PAD[a].some((i) => p.buttons[i]?.pressed)) now.add(a);
      const [x = 0, y = 0] = p.axes;
      if (x < -0.5) now.add('left');
      if (x > 0.5) now.add('right');
      if (y < -0.5) now.add('up');
      if (y > 0.5) now.add('down');
      start ||= Boolean(p.buttons[9]?.pressed);
    }
    if (start && !this.padStart) { this.use('pad'); this.anyKey(); this.menu.push('start'); }
    this.padStart = start;
    const before = this.padHeld;
    this.padHeld = now;
    this.#rebuild();
    for (const a of now) if (!before.has(a)) { this.use('pad'); this.anyKey(); this.#menuFor(a); this.#press(a); }
  }

  // touch takes the actions that fingers hold on the screen now; press queues a menu event.
  touch(now) {
    const before = this.touchHeld;
    this.touchHeld = now;
    this.#rebuild();
    for (const a of now) if (!before.has(a)) { this.#menuFor(a); this.#press(a); }
  }
  press(k) { this.menu.push(k); }

  // sample returns the input for the next simulated frame.
  sample() {
    let buttons = 0;
    for (const a in BUTTONS) if (this.held.has(a)) buttons |= BUTTONS[a];
    let move = 0;
    if (this.queue.length) {
      if (this.queue[0] !== this.sent) move = this.queue.shift(); // else one empty frame first
    } else if (this.sent && Object.keys(MOVES).some((a) => MOVES[a] === this.sent && this.held.has(a))) {
      move = this.sent;
    }
    this.sent = move;
    return { buttons, move };
  }

  takeMenu() { const m = this.menu; this.menu = []; return m; }
  clearPresses() { this.queue.length = 0; this.sent = 0; }
}
