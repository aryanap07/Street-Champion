// Every screen of the game. A screen has draw(v, t) and may have enter, leave, update and menu;
// t counts 60 Hz ticks since it opened. The app (main.js) switches between them with a fade.
import { H, W } from './gfx.js';
import { STAGES, stage } from './art/stages.js';
import { light } from './art/hours.js';
import { FIGHTERS, STILLS, card, celebrating, face, living, sprite, still, waiting } from './anim.js';
import { Figure } from './loose.js';
import { ACTIONS, ACTION_NAMES, PRESETS, actionNames, keyLabel } from './input.js';
import { Coach } from './coach.js';
import { C, GOLD, HOT, FACES, P1, P2, SEAT_BANK, SEAT_COLOR, STEELY, big, fit, loadFighters, panel, say, winners, wrap, namesOf } from './ui.js';
import { FightView, formatOf } from './fight.js';
import { LocalMatch } from './local.js';
import { createBot } from './bot.js';
import { PROFILES, quote, talk } from './profiles.js';
import { PHASE, ROSTER } from './sim.js';
import { LOOKS } from './crt.js';
import { MAX_PLAYERS, NAME_MAX, ROOM_SIZE, cleanName, cleanRoom, newRoom } from './proto.js';

// told picks the words for a keyboard or gamepad, or for a touch screen.
const told = (app, keys, touch) => (app.input.device === 'touch' ? touch : keys);
const seed64 = () => crypto.getRandomValues(new BigUint64Array(1))[0] >> 1n;

// scenery draws a place. Its time of day moves on slowly while the screen is open.
function scenery(v, place, cam, t, near = false) {
  const s = stage(place);
  light(v, s, t, near ? 0 : t / 900);
  s.draw(v, cam, t, false);
  if (near) s.near?.(v, cam, t);
}
// person draws a fighter who stands about on a screen; place tells apart those on the same one.
const person = (screen, place, v, char, name, x, y, bank, opts) => Figure.on(screen, place, char, FIGHTERS[char]).show(v, sprite(char, name), x, y, bank, opts);
// weave is a moving pattern of dark diagonal bands, line by line.
function weave(v, t, a, b, c = a) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) v.px[y * W + x] = ((x + y * 2 + (t >> 1)) >> 4) % 3 === 0 ? (y & 1 ? b : c) : a;
}

// What the first screens need. A worker draws the fighters' many poses meanwhile (anim.js).
// The place behind the title comes first, then the others, then the portraits, which that worker
// begins with: most of them have arrived by then.
const pictures = [() => stage(SHOW[0][2]), ...Array.from({ length: STAGES }, (_, i) => () => stage(i)), ...ROSTER.flatMap((_, c) => STILLS.map((kind) => () => still(c, kind)))];
let drawn = 0;
// prepare draws pictures for some milliseconds, but at least one, and reports whether all are done.
export function prepare(ms) {
  const until = performance.now() + ms;
  do { pictures[drawn]?.(); drawn = Math.min(drawn + 1, pictures.length); } while (drawn < pictures.length && performance.now() < until);
  return drawn === pictures.length;
}

export class Boot {
  constructor(app) { this.app = app; this.audio = [0, 1]; }
  enter() {
    this.since = performance.now();
    this.app.audio.load((n, all) => { this.audio = [n, all]; }).then(() => { this.audio = [1, 1]; });
  }
  // Nobody waits for the sound: browsers play none before a key is pressed, and it is ready soon.
  // A slow computer goes on drawing behind the title (see main.js).
  update() {
    if (this.app.session) { this.app.booted(); return; } // back to the match first
    const all = prepare(24), took = performance.now() - this.since;
    if (all ? took > 500 : took > 1200) this.app.booted();
  }
  draw(v, t) {
    v.clear(C.BLACK);
    const row = (y, name, value, ok) => { say(v, name, 72, y, C.GREY, 0); say(v, value, 312, y, ok ? C.GREEN : C.WHITE, 1); };
    say(v, 'STREET CHAMPION', W / 2, 40, C.YELLOW);
    say(v, 'SYSTEM CHECK', W / 2, 54, C.WHITE);
    row(84, 'RULES', this.app.sim.dataHash.slice(0, 8), true);
    if (t > 8) row(98, 'PICTURES', `${drawn}/${pictures.length}`, drawn === pictures.length);
    if (t > 16) row(112, 'SOUND', `${this.audio[0]}/${this.audio[1]}`, this.audio[0] === this.audio[1]);
    if (t > 24) for (let i = 0; i < 16; i++) v.rect(72 + i * 15, 140, 15, 12, i);
  }
}

const logo = (v, t) => {
  const drop = (n, from) => (t < n ? from : 0);
  if (t >= 4) v.sprite(big('STREET', t < 7 ? 58 : 36, { slant: 0.25, stretch: 1.12, depth: 4 }), W / 2 - 34 + drop(6, -20), 27, STEELY);
  if (t >= 14) v.sprite(big('CHAMPION', t < 17 ? 70 : 48, { slant: 0.25, stretch: 0.98, depth: 5, gap: 1.2 }), W / 2 + 2, 68, t < 20 && t & 2 ? HOT : GOLD);
};

// Who looks out of the title screen, and where: another pair each time it comes back.
const SHOW = [[6, 7, 6], [0, 4, 4], [2, 3, 2], [5, 7, 5], [1, 6, 1], [7, 2, 7], [3, 4, 3], [0, 1, 0]];
export class Title {
  constructor(app) { this.app = app; }
  enter(v) {
    this.show = SHOW[this.app.attract % SHOW.length]; this.app.place = this.show[2];
    loadFighters(v, this.show.slice(0, 2)); this.app.audio.play('title');
  }
  menu(k) { if (k === 'start' || k === 'ok') { this.app.audio.effect('start'); if (this.app.invite) { this.app.enterRoom(this.app.invite); this.app.go(new NameEntry(this.app)); } else this.app.go(new Menu(this.app)); } }
  // Once only: a second demo made while the picture fades would put its fighters into the first one's match.
  update() { if (this.t > 60 * 14 && !this.app.invite && !this.app.next) { const n = this.app.attract++; this.app.go([() => new Letter(this.app), () => new Demo(this.app), () => new Profile(this.app, Math.floor(n / 4) % ROSTER.length, true), () => new HowTo(this.app, true)][n % 4]()); } }
  draw(v, t) {
    scenery(v, this.app.place, 208 + Math.sin(t * 0.005) * 150, t);
    if (t === 14 && this.app.options.flash) v.whiten = 8;
    const { app } = this, [a, b] = this.show, far = Math.max(0, 26 - t) ** 2 / 3; // the two step in from the sides
    logo(v, t); // the faces are in front of the name, never behind it
    v.sprite(living(a, t), 76 - far, 206, P1); v.sprite(living(b, t + 150), W - 76 + far, 206, P2, { flip: true });
    v.rect(0, 206, W, 18, C.INK); v.rect(0, 206, W, 1, C.CREAM);
    if (t > 40 && t & 32) say(v, told(app, 'PRESS START', 'TAP TO START'), W / 2, 150, C.WHITE);
    if (t > 40) say(v, app.invite ? 'YOU ARE INVITED TO FIGHT WITH FRIENDS' : told(app, 'ENTER KEY OR GAMEPAD START', app.touch?.upright ? 'TURN SIDEWAYS FOR A BIGGER PICTURE' : 'TOUCH THE SCREEN'), W / 2, 212, app.invite ? C.YELLOW : C.CREAM);
  }
}

// Letter is how it all began: what Noor Vesper wrote to seven people.
const LETTER = ['COME TO THE HOUSE', 'WHEN THE CLOCK', 'STRIKES TWELVE.', '', 'BRING NOBODY.', 'BRING YOUR HANDS.', '', 'WIN, AND WHAT YOU', 'OWE ME IS FORGOTTEN.', '', 'LOSE, AND STAY', 'FOR BREAKFAST.', '', '           N. VESPER'];
export class Letter {
  constructor(app) { this.app = app; }
  enter(v) { loadFighters(v, [6]); }
  menu(k) { if (k === 'start' || k === 'ok') { this.app.audio.effect('start'); this.app.go(new Menu(this.app)); } }
  update() { if (this.t > 640) this.app.go(new Title(this.app)); }
  draw(v, t) {
    scenery(v, 6, 200 + t * 0.12, t, true);
    v.mesh(0, 0, W, H, C.INK);
    v.sprite(t > 90 ? card(6, 'charm') : living(6, t), 96, H, P1);
    panel(v, 196, 16, 178, 176, C.INK);
    LETTER.reduce((left, line, i) => { say(v, line.slice(0, Math.max(0, left)), 206, 30 + i * 11, i > 12 ? C.YELLOW : C.CREAM, 0); return left - line.length - 6; }, Math.floor(Math.max(0, t - 60) / 2));
    if (t & 32) say(v, told(this.app, 'PRESS START', 'TAP TO START'), 285, 204, C.WHITE);
  }
}

const ROW = 23; // between two items of a menu
export class Menu {
  constructor(app, at = 0) { this.app = app; this.at = at; }
  enter() { this.app.audio.play('title'); }
  get title() { return 'SELECT MODE'; }
  up() { return new Title(this.app); }
  get items() {
    const { app } = this;
    return [
      ['VERSUS', 'FIGHT WHOEVER IS WAITING ONLINE', () => { app.enterRoom(''); return new NameEntry(app); }],
      ['PLAY FRIENDS', '2, 3 OR 4 PLAYERS IN YOUR OWN ROOM', () => new Friend(app)],
      ['PRACTICE', 'FIGHT THE COMPUTER', () => new Select(app, 'practice')],
      ['FIGHTERS', 'WHO THEY ARE', () => new Profile(app, app.lastChar)],
      ['HOW TO PLAY', 'MOVES AND RULES', () => new HowTo(app)],
      ['OPTIONS', 'PICTURE, SOUND AND KEYS', () => new Options(app)],
    ];
  }
  menu(k) {
    const n = this.items.length, { audio } = this.app;
    if (k === 'up' || k === 'down') { this.at = (this.at + (k === 'up' ? n - 1 : 1)) % n; audio.effect('move'); }
    else if (k === 'ok' || k === 'start') { audio.effect('ok'); this.app.go(this.items[this.at][2]()); }
    else if (k === 'back') { audio.effect('back'); this.app.go(this.up()); }
  }
  tap(x, y) { // an item is chosen by touching it
    const i = Math.floor((y - 58) / ROW);
    if (i >= 0 && i < this.items.length) { this.at = i; this.menu('ok'); }
  }
  draw(v, t) {
    scenery(v, this.app.place ?? 1, 200 + Math.sin(t * 0.002) * 180, t); // a sweep, without a jump at its end
    v.dim = 9;
    v.sprite(big(this.title, 26), W / 2, 32, STEELY);
    this.items.forEach(([name], i) => {
      const on = i === this.at, y = 60 + i * ROW;
      if (on) { v.rect(84, y - 3, 216, 24, C.INK); v.rect(86, y - 1, 212, 20, t & 16 ? C.MAROON : C.NAVY); }
      v.sprite(big(name, 16, { depth: 1, slant: 0.15 }), W / 2, y + 9, on ? GOLD : STEELY);
    });
    say(v, this.items[this.at][1], W / 2, 206, C.CREAM);
  }
}

// Friend is where up to four who know each other arrange to meet.
export class Friend extends Menu {
  get title() { return 'PLAY FRIENDS'; }
  up() { return new Menu(this.app, 1); }
  get items() {
    const { app } = this;
    return [
      ['MAKE A ROOM', 'YOU GET A LINK TO SEND TO UP TO 3 FRIENDS', () => { app.enterRoom(newRoom()); return new NameEntry(app); }],
      ['JOIN A ROOM', 'YOU HAVE A CODE FROM A FRIEND', () => new CodeEntry(app)],
    ];
  }
}

// NameEntry asks what other players shall call this one. A keyboard types; a gamepad, or the
// arrows, pick from the letters on the screen.
const KEYS = ['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', "0123456789-.'"].map((r) => [...r]), LAST = ['SPACE', 'DELETE', 'DONE'];
export class NameEntry {
  constructor(app) { this.app = app; this.name = this.first; this.x = 0; this.y = 0; this.picking = false; }
  get first() { return this.app.options.name ?? ''; }
  get title() { return 'ENTER YOUR NAME'; }
  get max() { return NAME_MAX; }
  get help() { return ['YOUR RIVALS SEE THIS NAME', "LEFT EMPTY, IT IS YOUR FIGHTER'S NAME"]; }
  clean(s, typing) { return cleanName(s, typing); }
  up() { return this.app.room ? new Friend(this.app) : new Menu(this.app, 0); }
  enter() {
    this.app.audio.play('select');
    this.app.input.typing = (ch) => { if (this.app.next) return; this.picking = false; this.#edit(ch); };
  }
  leave() { this.app.input.typing = null; }
  #edit(ch) { // null takes the last letter away
    const before = this.name;
    this.name = ch === null ? before.slice(0, -1) : this.clean(before + ch, true);
    this.app.audio.effect(this.name === before ? 'back' : 'move');
  }
  #done() {
    const next = this.accept();
    this.app.audio.effect(next ? 'ok' : 'back');
    if (next) this.app.go(next);
  }
  accept() {
    const { app } = this;
    app.options.name = cleanName(this.name); app.applyOptions();
    return new Select(app, 'online');
  }
  tap(x, y) {
    const row = Math.floor((y - 86) / 18), wide = row === 3, col = Math.floor(wide ? (x - 75) / 78 : (x - 62) / 20);
    if (row < 0 || row > 3 || col < 0 || col >= (wide ? 3 : 13)) return;
    if (!wide) this.#edit(KEYS[row][col]); else if (col === 2) this.#done(); else this.#edit(col ? null : ' ');
  }
  menu(k) {
    if (k === 'back') { this.app.audio.effect('back'); this.app.go(this.up()); return; }
    if (k === 'start' || (k === 'enter' && !this.picking)) { this.#done(); return; }
    if (!this.picking) { this.picking = true; this.app.audio.effect('move'); return; } // the first press shows the cursor
    const wide = this.y === 3;
    if (k === 'ok' || k === 'enter') {
      if (!wide) this.#edit(KEYS[this.y][this.x]);
      else if (this.x === 2) this.#done();
      else this.#edit(this.x ? null : ' ');
      return;
    }
    if (k === 'left' || k === 'right') { const n = wide ? 3 : 13; this.x = (this.x + (k === 'left' ? n - 1 : 1)) % n; }
    else {
      this.y = (this.y + (k === 'up' ? 3 : 1)) % 4;
      if (this.y === 3 && !wide) this.x = Math.min(2, Math.floor(this.x / 4.4)); else if (wide) this.x = 2 + this.x * 4;
    }
    this.app.audio.effect('move');
  }
  draw(v, t) {
    weave(v, t, C.NAVY, C.INK, C.BLACK);
    v.sprite(big(this.title, 22), W / 2, 24, STEELY);
    const { max } = this, left = W / 2 - max * 8, line = this.help;
    v.rect(left - 8, 46, max * 16 + 16, 30, C.INK); v.rect(left - 6, 48, max * 16 + 12, 26, C.MAROON);
    for (let i = 0; i < max; i++) {
      const x = left + i * 16, at = i === Math.min(this.name.length, max - 1);
      v.rect(x + 1, 69, 13, 2, at && t & 16 ? C.YELLOW : C.BROWN);
      if (this.name[i]) say(v, this.name[i], x, 52, C.WHITE, 0, 2);
    }
    KEYS.forEach((row, y) => row.forEach((ch, x) => this.#key(v, t, ch, 62 + x * 20, 90 + y * 18, 20, this.y === y && this.x === x)));
    LAST.forEach((word, x) => this.#key(v, t, word, 82 + x * 78, 146, 64, this.y === 3 && this.x === x));
    say(v, line[0], W / 2, 172, C.CREAM); say(v, line[1], W / 2, 184, C.CREAM);
    say(v, this.app.input.device === 'touch' ? 'TOUCH THE LETTERS, THEN DONE' : this.picking ? 'PICK LETTERS, THEN DONE   ESC BACK' : 'TYPE IT   ENTER ACCEPT   ESC BACK', W / 2, 208, C.GREY);
  }
  #key(v, t, str, x, y, w, on) {
    on &&= this.picking;
    if (on) v.rect(x, y - 4, w, 15, t & 8 ? C.YELLOW : C.ORANGE);
    say(v, str, x + w / 2, y, on ? C.INK : str.length === 1 && !this.clean(str) ? C.STEEL : C.WHITE);
  }
}

// CodeEntry takes the code of a friend's room.
export class CodeEntry extends NameEntry {
  get first() { return ''; }
  get title() { return 'ENTER THE CODE'; }
  get max() { return ROOM_SIZE; }
  get help() { return ['YOUR FRIEND SEES IT WHILE WAITING', 'IT HAS FOUR LETTERS OR NUMBERS']; }
  clean(s) { return cleanRoom(s); }
  up() { return new Friend(this.app, 1); }
  accept() {
    if (this.name.length < ROOM_SIZE) return null;
    this.app.enterRoom(this.name);
    return new NameEntry(this.app);
  }
}

// Bars on the select screen are read from the fighters' data.
function traits(c) {
  const moves = c.moves, dmg = Math.max(...moves.map((m) => m.damage)), reach = Math.max(...moves.flatMap((m) => m.frames.flatMap((f) => (f.hit ?? []).map((h) => h[0] + h[2]))));
  return [['POWER', (dmg - 90) / 70], ['SPEED', (c.walk_forward - 400) / 360], ['REACH', (reach - 40) / 36], ['STAMINA', (c.health - 700) / 460]];
}

// atHome shows a fighter at home on the left: the portrait, and the whole figure beside it. The
// picture is moved up, to leave room for the words below.
function atHome(screen, v, t, at, bank, { pic, body, slide = 0, solid = -1, cpu = false }) {
  const home = stage(at), name = screen.app.data.characters[at].name.toUpperCase();
  v.setClip(0, 0, LEFT, H);
  scenery(v, at, 170 + Math.sin(t * 0.004) * 60, t, true);
  v.px.copyWithin(0, 26 * W);
  v.sprite(pic, 62 - slide * 16, 180, bank, { solid });
  const x = 148 + Math.max(0, slide - 2) * 14;
  for (let y = -4; y <= 4; y++) { const w = Math.round(25 * Math.sqrt(1 - (y / 5) ** 2)); v.mesh(x - w, 173 + y, w * 2, 1, C.INK); }
  person(screen, 0, v, at, body, x, 173, bank, { wind: home.wind });
  v.setClip();
  v.sprite(big(name, 17, { depth: 2 }), LEFT / 2, 15, cpu ? HOT : GOLD);
  const wide = home.name.length * 8 + 8; v.rect((LEFT - wide) / 2, 26, wide, 11, C.INK); say(v, home.name, LEFT / 2, 28, C.CREAM);
}
const LEFT = 194, CELL = [47, 46]; // the panel at the right of the select screen, and the windows on it
const SPEECH = 92; // ticks for what a fighter says on being chosen; a button skips it
// even breaks words into lines of about the same length.
const even = (words, max) => { const n = wrap(words, max).length; while (wrap(words, max - 1).length === n && max > 13) max--; return wrap(words, max); };
// speech types out the words at the bottom of the screen, n letters so far.
const speech = (v, words, n, color = C.YELLOW) => even(words, 40).reduce((left, line, i) => { say(v, line.slice(0, Math.max(0, left)), W / 2, 187 + i * 10, color); return left - line.length; }, Math.floor(n));
export class Select {
  constructor(app, mode) { this.app = app; this.mode = mode; this.at = app.lastChar ?? 0; this.stageOf = 0; this.picked = [0, 0]; this.lock = 0; }
  enter(v) {
    this.v = v; this.app.audio.play('select');
    FIGHTERS.forEach((f, i) => v.setBank(FACES + i * 2, f.PALETTES[0]));
    this.#dress();
  }
  #dress() { loadFighters(this.v, this.stageOf ? [this.picked[0], this.at] : [this.at]); } // the same fighter twice wears other colours
  #turn(to) { this.at = to; this.changed = this.t; this.#dress(); }
  menu(k) {
    if (this.lock) { if ((k === 'ok' || k === 'start') && this.t - this.lock > 12) this.lock = this.t - SPEECH; return; }
    const { audio } = this.app, n = ROSTER.length, step = { left: n - 1, right: 1, up: 4, down: 4 }[k];
    if (step) { audio.effect('move'); this.#turn((this.at + step) % n); }
    else if (k === 'ok' || k === 'start') { audio.effect('ok'); this.picked[this.stageOf] = this.at; this.lock = this.t + 1; }
    else if (k === 'back') { audio.effect('back'); if (this.stageOf) { this.stageOf = 0; this.#turn(this.picked[0]); } else this.app.go(this.mode === 'online' ? new NameEntry(this.app) : new Menu(this.app, 2)); }
  }
  tap(x, y) { // another fighter's window changes to them, anything else accepts
    const c = Math.floor((x - LEFT - 2) / CELL[0]), r = Math.floor((y - 24) / CELL[1]), i = r * 4 + c;
    if (this.lock || c < 0 || c > 3 || r < 0 || r > 1 || i === this.at) this.menu('ok');
    else { this.app.audio.effect('move'); this.#turn(i); }
  }
  update() {
    if (!this.lock || this.t - this.lock < SPEECH) return;
    this.lock = 0;
    const { app } = this;
    if (this.mode === 'online') { app.lastChar = this.picked[0]; app.go(waitingRoom(app, this.picked[0])); }
    else if (this.stageOf === 0) { app.lastChar = this.picked[0]; this.stageOf = 1; this.#turn((this.at + 1) % ROSTER.length); }
    else app.go(new Versus(app, [...this.picked]));
  }
  draw(v, t) {
    const cpu = this.stageOf === 1, { at, lock } = this, c = this.app.data.characters[at], bank = cpu ? P2 : P1;
    const since = t - (this.changed ?? -99), flash = lock && t - lock < 4 && this.app.options.flash; // once: quick repeats can harm
    // Whoever is looked at for long looks back.
    const pic = lock || (since > 200 && since % 420 > 200 && since % 420 < 330) ? card(at, 'charm') : living(at, t);
    atHome(this, v, t, at, bank, { pic, body: lock ? celebrating(at, t - lock) : waiting(at, since), slide: Math.max(0, 8 - since), solid: flash ? C.WHITE : -1, cpu });
    // The panel: a window for each with a cursor, and what the fighter is good at.
    v.rect(LEFT - 4, 0, W, 180, C.INK); v.rect(LEFT - 3, 0, 1, 180, C.CREAM); v.rect(LEFT - 1, 0, W, 180, cpu ? C.MAROON : C.NAVY);
    for (let y = 0; y < 180; y += 2) v.rect(LEFT - 1, y, W, 1, C.INK);
    say(v, cpu ? 'CHOOSE A RIVAL' : 'CHOOSE A FIGHTER', LEFT + 95, 8, C.YELLOW);
    ROSTER.forEach((_, i) => {
      const X = LEFT + 4 + (i % 4) * CELL[0], Y = 26 + (i > 3 ? CELL[1] : 0), on = i === at;
      v.rect(X - 2, Y - 2, 46, 44, on ? (t & 8 ? C.YELLOW : C.WHITE) : C.BLACK); v.rect(X, Y, 42, 40, on ? (cpu ? C.RED : C.BLUE) : C.NAVY);
      v.setClip(X, Y, X + 42, Y + 40); v.sprite(face(i, on && lock ? 'win' : 'set'), X + 21, Y + 40, FACES + i * 2); v.setClip();
      const tag = on ? (cpu ? 'CPU' : 'YOU') : cpu && i === this.picked[0] ? 'YOU' : '';
      if (tag) { v.rect(X + 8, Y - 5, 26, 9, C.INK); say(v, tag, X + 21, Y - 4, on ? C.YELLOW : C.CREAM); }
    });
    traits(c).forEach(([name, val], i) => {
      const y = 124 + i * 13, n = Math.min(Math.round(Math.max(0.15, Math.min(1, val)) * 12), 1 + since); // the bars fill up
      say(v, name, LEFT + 4, y, C.CREAM, 0);
      for (let k = 0; k < 12; k++) v.rect(LEFT + 66 + k * 10, y, 8, 7, k < n ? (k > 8 ? C.ORANGE : C.YELLOW) : C.DARK);
    });
    v.rect(0, 178, W, 46, C.INK); v.rect(0, 179, W, 1, C.CREAM); v.rect(0, 181, W, 43, C.BLACK);
    if (lock) { speech(v, PROFILES[at].pick, 1.6 * (t - lock)); return; }
    even(c.blurb, 46).forEach((line, i) => say(v, line, W / 2, 187 + i * 10, C.WHITE));
    say(v, told(this.app, 'ARROWS CHOOSE   START ACCEPT', 'TOUCH ONE TO CHOOSE, AGAIN TO ACCEPT'), W / 2, 213, C.GREY);
  }
}

// Profile tells who a fighter is, and on its second page what they would rather not tell. The portrait
// goes through all their moods meanwhile.
const MOODS = [['set', 'CALM', 200], ['charm', 'CHARM', 190], ['win', 'GLAD', 130], ['fury', 'ANGRY', 130], ['lose', 'HURT', 130]], ROUND = MOODS.reduce((n, m) => n + m[2], 0);
export class Profile {
  constructor(app, at = 0, auto = false) { this.app = app; this.at = at; this.auto = auto; this.since = 0; this.page = 0; }
  enter(v) { this.v = v; if (!this.auto) this.app.audio.play('select'); loadFighters(v, [this.at]); }
  menu(k) {
    const { audio } = this.app, n = ROSTER.length, step = { left: n - 1, right: 1 }[k];
    if ((k === 'up' || k === 'down') && !this.auto) { audio.effect('move'); this.page ^= 1; }
    else if (step && !this.auto) { audio.effect('move'); this.at = (this.at + step) % n; this.since = this.t; loadFighters(this.v, [this.at]); }
    else if (k === 'ok' || k === 'start' || k === 'back') { audio.effect(k === 'back' ? 'back' : 'ok'); this.app.go(this.auto ? new Title(this.app) : new Menu(this.app, 3)); }
  }
  tap(x, y) { this.menu(y > 180 ? 'back' : x > LEFT ? 'down' : x < LEFT / 2 ? 'left' : 'right'); }
  update() { if (this.auto) this.page = Math.floor(this.t / 260) & 1; if (this.auto && this.t > ROUND + 60) this.app.go(new Title(this.app)); }
  draw(v, t) {
    const { at } = this, p = PROFILES[at], age = t - this.since;
    let k = age % ROUND, m = 0; while (k >= MOODS[m][2]) k -= MOODS[m++][2];
    const [mood] = MOODS[m], body = mood === 'win' ? celebrating(at, k) : mood === 'lose' ? 'kneel' : mood === 'fury' ? (k < 12 ? 'hp0' : k < 60 ? 'hp2' : k < 72 ? 'hp4' : 'stance') : waiting(at, age);
    atHome(this, v, t, at, P1, { pic: mood === 'set' ? living(at, t) : card(at, mood), body, slide: Math.max(0, 8 - age) });
    v.rect(LEFT - 4, 0, W, 180, C.INK); v.rect(LEFT - 3, 0, 1, 180, C.CREAM); v.rect(LEFT - 1, 0, W, 180, C.NAVY);
    for (let y = 0; y < 180; y += 2) v.rect(LEFT - 1, y, W, 1, C.INK);
    if (!this.page) [['AGE', p.age], ['HEIGHT', `${p.cm} CM`], ['WEIGHT', `${p.kg} KG`]].forEach(([name, val], i) => { const x = LEFT + 4 + i * 62; v.rect(x, 8, 58, 25, C.INK); say(v, name, x + 29, 11, C.GREY); say(v, String(val), x + 29, 22, C.YELLOW); });
    else { v.rect(LEFT + 4, 8, 182, 25, C.INK); say(v, 'WHAT THE LETTER', LEFT + 95, 11, C.GREY); say(v, 'DOES NOT SAY', LEFT + 95, 22, C.YELLOW); }
    let y = 40;
    const other = this.app.data.characters[p.tie[0]].name.toUpperCase();
    for (const [name, words] of this.page ? [['WANTS', p.wants], ['SECRET', p.secret], [other, p.tie[1]]] : [['FIGHTS WITH', p.fights], ['NATURE', p.nature], ['LOVES', p.loves], ["CAN'T STAND", p.hates]]) {
      say(v, name, LEFT + 5, y, C.ORANGE, 0); y += 10;
      for (const line of even(words, 22)) { say(v, line, LEFT + 5, y, C.WHITE, 0); y += 9; }
      y += this.page ? 5 : 4;
    }
    MOODS.forEach(([, name], i) => { const x = LEFT + [0, 35, 77, 111, 153][i]; if (i === m) v.rect(x - 1, 166, name.length * 8 + 1, 11, C.RED); say(v, name, x, 168, i === m ? C.WHITE : C.STEEL, 0); });
    v.rect(0, 178, W, 46, C.INK); v.rect(0, 179, W, 1, C.CREAM); v.rect(0, 181, W, 43, C.BLACK);
    if (mood === 'charm') speech(v, p.pick, k / 1.5); else speech(v, p.says, age - 10);
    say(v, this.auto ? told(this.app, 'PRESS START', 'TAP TO START') : told(this.app, 'LEFT RIGHT: NEXT   DOWN: MORE   START: BACK', 'TOUCH THE PICTURE: NEXT   WORDS: MORE   HERE: BACK'), W / 2, 213, C.GREY);
  }
}

// afterMatch is the screen that follows a match which is over.
export function afterMatch(app, match, mode) {
  const r = match.result;
  if (!r) return new Menu(app);
  if (r.reason !== 0) return new Message(app, r.reason === 1 ? 'shutting_down' : 'internal');
  return new Result(app, { result: r.result, slot: match.slot, chars: match.chars, seed: match.seed, mode, names: match.names, wins: match.confirmed.p.map((p) => p.wins) });
}

const clock = (since) => { const s = Math.floor((performance.now() - since) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// searchEnded goes on to whatever ended the wait for a rival, and says whether anything did.
function searchEnded(app, s) {
  if (s.status === 'playing') { app.audio.effect('bell'); app.go(new Fight(app, s, 'online'), true); }
  else if (s.status === 'failed') app.go(new Message(app, s.failure));
  else if (s.status === 'over' && s.result) app.go(afterMatch(app, s, 'online')); // it was played while the tab was hidden
  else return false;
  return true;
}
// waitingRoom is the screen on which a player waits: for anyone, or in a room for friends.
export const waitingRoom = (app, ...args) => (app.room ? new Lobby(app, ...args) : new Queue(app, ...args));

// Queue waits for a rival.
export class Queue {
  constructor(app, char, session = null, since = 0) { this.app = app; this.char = char; this.session = session; this.since = since; this.at = 0; this.told = null; }
  get online() { return true; }
  get waiting() { return true; }
  enter(v) {
    loadFighters(v, [this.char, this.char]); this.app.audio.play('select');
    if (!this.session) { this.session = this.app.connect(this.char); this.since = performance.now(); }
  }
  get items() {
    const { app } = this;
    return [
      ['WARM UP', () => { app.audio.effect('ok'); app.go(new Warmup(app, this.session, this.char, this.since)); }],
      ['LEAVE', () => this.leaveRoom()],
    ];
  }
  leaveRoom() { this.app.audio.effect('back'); this.session.leave(); this.app.go(new Select(this.app, 'online')); }
  menu(k) {
    const n = this.items.length;
    if (k === 'back') this.leaveRoom();
    else if (k === 'left' || k === 'up') { this.at = (this.at + n - 1) % n; this.app.audio.effect('move'); }
    else if (k === 'right' || k === 'down') { this.at = (this.at + 1) % n; this.app.audio.effect('move'); }
    else this.items[this.at][1]();
  }
  tap(x, y) {
    const n = this.items.length, i = Math.floor((x - (W / 2 - n * this.wide / 2)) / this.wide);
    if (y > 188 && i >= 0 && i < n) { this.at = i; this.items[i][1](); }
  }
  get wide() { return 100; }
  update() { searchEnded(this.app, this.session); }
  buttons(v, t) {
    const { items, wide } = this;
    items.forEach(([name], i) => {
      const x = W / 2 + (i - (items.length - 1) / 2) * wide, on = i === this.at, half = wide / 2 - 3;
      v.rect(x - half, 190, half * 2, 16, C.INK); v.rect(x - half + 1, 191, half * 2 - 2, 14, on ? (t & 16 ? C.MAROON : C.RED) : C.NAVY);
      say(v, name, x, 195, on ? C.YELLOW : C.WHITE);
    });
  }
  draw(v, t) {
    weave(v, t, C.INK, C.NAVY, C.BLACK);
    v.sprite(big(this.session?.status === 'connecting' ? 'CONNECTING' : 'WAITING FOR A RIVAL', 20), W / 2, 24, STEELY);
    for (let y = 0; y < 6; y++) v.rect(60 - y * 4, 172 + y, 264 + y * 8, 1, y % 2 ? C.BROWN : C.MAROON);
    person(this, 0, v, this.char, waiting(this.char, t), 116, 172, P1, { wind: 0.12 });
    // A lead line drops and comes up again while the harbour is searched.
    const d = Math.abs(((t * 0.7) % 100) - 50);
    v.rect(262, 50, 1, 46 + d, C.CREAM); for (let y = 56; y < 96 + d; y += 12) v.rect(261, y, 3, 2, C.RED);
    v.rect(259, 96 + d, 7, 10, C.STEEL); v.rect(260, 96 + d, 2, 10, C.GREY); v.rect(246, 46, 34, 5, C.BROWN); v.rect(246, 46, 34, 1, C.CREAM);
    say(v, clock(this.since), 262, 160, C.YELLOW);
    this.buttons(v, t);
    say(v, t < 60 * 15 ? 'THE FIGHT STARTS AS SOON AS THEY ARRIVE' : 'QUIET TODAY? TRY PLAY FRIENDS', W / 2, 212, C.GREY);
  }
}

// Lobby is a private room. Up to four friends gather in it, and the first of them starts the fight.
const HOW = { 1: 'SEND THE LINK, OR TELL THEM THE CODE', 2: 'ONE AGAINST ONE. FIRST TO WIN 2 ROUNDS', 3: 'ALL AGAINST ALL. FIRST TO WIN 2 ROUNDS', 4: 'ALL AGAINST ALL. FIRST TO WIN 2 ROUNDS' };
export class Lobby extends Queue {
  enter(v) { super.enter(v); this.v = v; this.count = this.members.length; this.colors = ''; this.ready = null; }
  // members are the players in the room; until the server has answered, this one alone.
  get members() { return this.session?.lobby?.members ?? [{ char: this.char, name: this.app.options.name }]; }
  get you() { return this.session?.lobby?.you ?? 0; }
  get canStart() { return this.you === 0 && this.members.length > 1; }
  get wide() { return 92; }
  get items() {
    const { app } = this;
    return [
      ...(this.canStart ? [['START', () => this.#start()]] : []),
      [typeof navigator.share === 'function' && app.input.device === 'touch' ? 'SEND LINK' : 'COPY LINK', () => this.#share()], ...super.items,
    ];
  }
  #start() { // a press meant for another button must not start the fight just as a friend comes in
    if (this.ready === null || this.t - this.ready < 30) return;
    this.app.audio.effect('start'); this.session.begin();
  }
  async #share() {
    const { app } = this, url = app.link, tell = (s) => { this.told = s; this.toldAt = this.t; };
    app.audio.effect('ok');
    try {
      if (app.input.device === 'touch' && navigator.share) { await navigator.share({ title: 'Street Champion', text: 'Fight with me in Street Champion!', url }); return; }
    } catch (e) { if (e.name === 'AbortError') return; } // thought better of it
    try { await navigator.clipboard.writeText(url); tell('COPIED! PASTE IT TO YOUR FRIENDS'); } catch { tell('COPYING FAILED. TELL THEM THE CODE'); }
  }
  update() {
    if (searchEnded(this.app, this.session)) return;
    const { members } = this, n = members.length;
    if (n !== this.count) { this.app.audio.effect(n > this.count ? 'bell' : 'back'); this.count = n; }
    if (this.canStart !== (this.ready !== null)) { // START appears in front of the others, or goes
      this.ready = this.canStart ? this.t : null;
      this.at = this.canStart ? 0 : Math.max(0, this.at - 1);
    }
  }
  draw(v, t) {
    const { app, session, members, you } = this, n = members.length, lobby = session?.lobby, names = namesOf(app.data.characters, members.map((m) => m.char), members.map((m) => m.name));
    const colors = members.map((m) => m.char).join('');
    if (colors !== this.colors) { loadFighters(v, members.map((m) => m.char)); this.colors = colors; }
    weave(v, t, C.INK, C.NAVY, C.BLACK);
    v.sprite(big(session?.status === 'connecting' ? 'CONNECTING' : n === 1 ? 'INVITE YOUR FRIENDS' : `${n} OF ${MAX_PLAYERS} ARE HERE`, 17), W / 2, 15, STEELY);
    v.rect(94, 30, 196, 22, C.INK); v.rect(95, 31, 194, 20, C.MAROON);
    say(v, 'ROOM CODE', 104, 38, C.CREAM, 0); say(v, app.room, 280, 33, C.WHITE, 1, 2);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const x = 6 + i * 94, mid = x + 45, m = members[i];
      v.rect(x, 57, 90, 112, C.INK); v.rect(x + 1, 58, 88, 110, m ? SEAT_COLOR[i] : C.DARK); v.rect(x + 2, 59, 86, 108, i % 2 ? C.BLACK : C.INK);
      for (let y = 60; y < 151; y += 2) v.rect(x + 2, y, 86, 1, m ? C.NAVY : C.BLACK);
      const seat = () => { v.rect(x + 2, 60, 22, 11, C.INK); say(v, `${i + 1}P`, x + 6, 62, m ? SEAT_COLOR[i] : C.DARK, 0); };
      if (!m) { seat(); say(v, 'FREE', mid, 104, t & 32 ? C.STEEL : C.DARK); continue; }
      v.setClip(x + 2, 59, x + 88, 151);
      v.sprite(living(m.char, t + i * 31), mid + (i > 1 ? 6 : -6), 180, SEAT_BANK[i], { flip: i > 1 });
      v.setClip(); seat();
      say(v, fit(names[i], 86), mid, 155, i === you ? C.YELLOW : C.WHITE);
      const tag = i === you ? 'YOU' : i === 0 ? 'HOST' : '';
      if (tag) { v.rect(x + 82 - tag.length * 8, 60, tag.length * 8 + 6, 11, C.INK); say(v, tag, x + 86, 62, i === you ? C.YELLOW : C.CREAM, 1); }
    }
    const [host] = names, fresh = this.told && t - this.toldAt < 240;
    const [line, color] = lobby?.starting ? ['HERE WE GO...', C.YELLOW]
      : lobby?.fighting && n === 1 ? ['YOUR FRIENDS ARE FIGHTING. YOU ARE NEXT', C.YELLOW]
        : lobby?.seconds ? [`THE ROOM IS FULL. FIGHT IN ${lobby.seconds}`, C.YELLOW]
          : n === 1 ? ['ROOM FOR UP TO 4 PLAYERS', C.CREAM]
            : you === 0 ? ['ALL HERE? PRESS START', t & 16 ? C.YELLOW : C.WHITE] : [`${host} STARTS THE FIGHT`, C.CREAM];
    say(v, line, W / 2, 176, color);
    this.buttons(v, t);
    say(v, fresh ? this.told : HOW[n], W / 2, 212, fresh ? C.GREEN : C.GREY);
  }
}

export class Versus {
  // The first fight is at the rival's home, a rematch anywhere.
  constructor(app, chars, again = false) { this.app = app; this.chars = chars; this.seed = seed64(); if (!again) this.seed += BigInt(chars[1]) - this.seed % BigInt(STAGES); }
  enter(v) { loadFighters(v, this.chars); this.app.audio.play('versus'); }
  menu(k) { if ((k === 'start' || k === 'ok') && this.t > 20) this.next(); }
  update() { if (this.t > 270 && !this.app.next) this.next(); }
  next() {
    if (this.left) return;
    this.left = true;
    const { app, chars } = this, bot = createBot(app.options.level);
    const match = new LocalMatch({ sim: app.sim, chars, seed: this.seed, players: [() => app.input.sample(), bot] });
    app.go(new Fight(app, match, 'practice'));
  }
  draw(v, t) {
    const { chars, app } = this, names = namesOf(app.data.characters, chars);
    for (let y = 0; y < H; y++) { const cut = Math.round(192 + (112 - y) * 0.35), k = ((y + t * 3) >> 3) % 4 === 0; v.rect(0, y, cut, 1, k ? C.BLUE : C.NAVY); v.rect(cut, y, W - cut, 1, k ? C.RED : C.MAROON); v.rect(cut - 1, y, 3, 1, C.CREAM); }
    for (const i of [0, 1]) {
      const x = i ? 292 : 92, off = Math.max(0, 12 - t) * 22 * (i ? 1 : -1);
      v.sprite(card(chars[i], t > 16 && t < 40 || t > 210 ? 'fury' : 'set'), x + off, 178, i ? P2 : P1, { flip: i === 1 });
      v.sprite(big(names[i], chars[0] === chars[1] ? 14 : 17, { depth: 2 }), x + off, 184, i ? HOT : GOLD);
    }
    v.rect(0, 196, W, 28, C.INK); v.rect(0, 197, W, 1, C.CREAM);
    const [first, ...words] = talk(...chars); // one speaks, the other answers
    words.forEach((w, k) => { const i = k ? 1 - first : first, n = t - (k ? 116 : 36); if (n > 0) even(w, 22).reduce((left, line, j) => { say(v, line.slice(0, Math.max(0, left)), i ? 288 : 96, 202 + j * 10, i ? C.ORANGE : C.CYAN); return left - line.length; }, Math.floor(n * 0.7)); });
    if (t > 24) say(v, stage(Number(this.seed % BigInt(STAGES))).name, W / 2, 12, C.WHITE);
    if (t > 16) v.sprite(big('VS', t < 19 ? 100 : 60), W / 2, 92, GOLD);
    if (t === 16 && app.options.flash) v.whiten = 10;
  }
}

export class Fight {
  constructor(app, match, mode) { this.app = app; this.match = match; this.mode = mode; }
  enter(v) {
    const { match, app, mode } = this;
    app.input.clearPresses();
    this.view = new FightView({ match, data: app.data, audio: mode === 'demo' ? { effect() {} } : app.audio, options: app.options, mode, cards: match.chars.map((c) => [card(c), card(c, 'fury')]) });
    this.view.loadPalette(v);
    if (mode !== 'demo') app.audio.play(this.view.song);
    this.pause = null;
    const { options } = app;
    if (mode === 'online' && app.input.device !== 'touch' && match.confirmed?.round === 1 && (options.matches ?? 0) < 3) { options.matches = (options.matches ?? 0) + 1; app.applyOptions(); this.view.keys = () => actionNames(app.input); }
    if (mode === 'practice' && options.taught === false) {
      this.coach = new Coach();
      const rival = match.players[1];
      match.players[1] = (...a) => (this.coach.busy ? { buttons: 0, move: 0 } : rival(...a));
    }
  }
  get online() { return this.mode === 'online'; }
  get home() { return new Menu(this.app, !this.online ? 2 : this.app.room ? 1 : 0); }
  leave() { if (this.match.status !== 'over' && this.match.status !== 'failed') this.match.leave(); }
  menu(k) {
    const { app } = this;
    if (this.mode === 'demo') { if (k === 'start' || k === 'ok') { app.audio.effect('start'); app.go(new Menu(app)); } return; }
    if (this.pause === null) {
      if (k === 'escape' || k === 'start') this.#open(); // not 'back': that is also the throw button
      return;
    }
    const items = this.items;
    if (k === 'up' || k === 'down') { this.pause = (this.pause + (k === 'up' ? items.length - 1 : 1)) % items.length; app.audio.effect('move'); }
    else if (k === 'ok' || k === 'start') { app.audio.effect('ok'); items[this.pause][1](); }
    else if (k === 'back' || k === 'escape') this.#close();
  }
  tap(x, y) {
    if (this.mode === 'demo') { this.menu('start'); return; }
    if (this.pause === null) return;
    const i = Math.floor((y - 95) / 20);
    if (i >= 0 && i < this.items.length) { this.pause = i; this.menu('ok'); }
  }
  #open() { this.pause = 0; this.app.audio.effect('back'); if (this.mode === 'practice') this.match.paused = true; }
  #close() { this.pause = null; this.match.paused = false; this.app.input.clearPresses(); }
  get items() {
    const { app } = this, quit = () => { this.match.leave(); app.go(this.home); };
    if (this.mode === 'online') return [['FIGHT ON', () => this.#close()], ['GIVE UP', quit]];
    return [['RESUME', () => this.#close()], [`SHOW BOXES ${this.view.boxes ? 'ON' : 'OFF'}`, () => { this.view.boxes = !this.view.boxes; }], ['QUIT', quit]];
  }
  update(now) {
    const { match, app } = this;
    if (match.status === 'failed') { app.go(new Message(app, match.failure)); return; }
    const state = match.view(now);
    if (!match.paused) this.view.update(state);
    if (this.coach && !match.paused && state.phase === PHASE.FIGHT) {
      if (this.coach.update(state.p[0]) && this.coach.learnt > 2) { app.options.taught = true; app.applyOptions(); }
      if (app.touch) app.touch.glow = this.coach.asks;
    }
    if (match.status === 'over' && !this.over) {
      this.over = true;
      app.go(this.mode === 'demo' ? new Title(app) : afterMatch(app, match, this.mode));
    }
    if (this.mode === 'demo' && this.t > 60 * 32) app.go(new Title(app));
  }
  draw(v) {
    this.view.draw(v);
    if (this.pause === null) { if (this.coach && this.match.confirmed.phase === PHASE.FIGHT) this.coach.draw(v, actionNames(this.app.input)); return; }
    const { items } = this, h = 34 + items.length * 20;
    if (this.mode === 'practice') v.mesh(0, 0, W, H, C.INK);
    panel(v, 112, 74, 160, h);
    say(v, this.mode === 'online' ? 'LEAVE THE MATCH?' : 'PAUSE', W / 2, 84, C.YELLOW);
    items.forEach(([name], i) => { say(v, name, W / 2, 102 + i * 20, i === this.pause ? C.WHITE : C.GREY); if (i === this.pause) say(v, '>', 118, 102 + i * 20, C.YELLOW, 0); });
  }
}

// Warmup is practice while the search for a rival goes on. The real fight cuts in.
export class Warmup extends Fight {
  constructor(app, session, char, since) {
    super(app, new LocalMatch({ sim: app.sim, chars: [char, Number(seed64() % BigInt(ROSTER.length))], seed: seed64(), players: [() => app.input.sample(), createBot(app.options.level)] }), 'practice');
    Object.assign(this, { session, char, since });
  }
  get online() { return true; }
  get waiting() { return true; }
  get items() {
    const { app, session } = this;
    return [super.items[0], ['STOP WARMING UP', () => app.go(waitingRoom(app, this.char, session, this.since))], ['STOP WAITING', () => { session.leave(); app.go(this.home); }]];
  }
  update(now) {
    if (searchEnded(this.app, this.session)) return;
    if (this.match.status === 'over') { if (!this.app.next) this.app.go(new Warmup(this.app, this.session, this.char, this.since)); return; }
    super.update(now);
  }
  draw(v) {
    super.draw(v);
    const { lobby } = this.session, n = lobby?.members.length ?? 1, host = lobby?.you === 0 && n > 1;
    v.rect(40, 211, 304, 11, C.INK);
    say(v, !this.app.room ? `WARM-UP  WAITING FOR A RIVAL ${clock(this.since)}` : host ? `${n} OF ${MAX_PLAYERS} ARE HERE. GO BACK TO START` : `WARM-UP  ROOM ${this.app.room}  ${n} OF ${MAX_PLAYERS} ARE HERE`, W / 2, 213, host && this.t & 16 ? C.WHITE : C.YELLOW);
  }
}

export class Demo extends Fight {
  constructor(app) {
    const n = app.attract >> 2, chars = [[6, 7], [2, 5, 4, 1], [0, 3], [7, 3, 6], [4, 1], [2, 5], [5, 6, 0, 4], [1, 7]][n % 8];
    super(app, new LocalMatch({ sim: app.sim, chars, seed: BigInt(chars.length === 2 ? chars[0] : n), players: chars.map(() => createBot(2)) }), 'demo');
  }
}

export class Result {
  constructor(app, info) { this.app = app; Object.assign(this, info); this.best = winners(this.result); this.draw_ = this.best.length > 1; this.won = !this.draw_ && this.best[0] === this.slot; this.count = 9; }
  enter(v) { loadFighters(v, this.chars); this.app.audio.play(this.won ? 'win' : 'lose'); }
  menu(k) {
    if (this.t < 50) return;
    const { app } = this;
    if (k === 'start' || k === 'ok') { app.audio.effect('start'); app.go(this.mode === 'online' ? waitingRoom(app, this.chars[this.slot]) : new Versus(app, this.chars, true)); }
    else if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, this.mode !== 'online' ? 2 : app.room ? 1 : 0)); }
  }
  update() {
    const left = 9 - Math.floor(Math.max(0, this.t - 240) / 60);
    if (left !== this.count && left >= 0) { this.count = left; this.app.audio.effect('tick'); }
    if (left < 0) this.app.go(new Title(this.app));
  }
  // ranking shows all players of a brawl side by side.
  #ranking(v) {
    const n = this.chars.length, wide = W / n, names = namesOf(this.app.data.characters, this.chars, this.names);
    for (let i = 0; i < n; i++) {
      const x = Math.round(i * wide) + 4, w = Math.floor(wide) - 8, mid = x + w / 2, best = this.best.includes(i);
      v.rect(x, 40, w, 116, best ? C.YELLOW : C.INK); v.rect(x + 2, 42, w - 4, 112, best ? C.BLUE : C.DARK);
      v.setClip(x + 2, 42, x + w - 2, 154);
      v.sprite(card(this.chars[i], best ? (this.draw_ ? 'set' : 'win') : 'lose'), mid, 160, SEAT_BANK[i], { flip: i >= n / 2 });
      if (!best) v.mesh(x + 2, 42, w - 4, 112, C.INK);
      v.setClip();
      const need = formatOf(this.app.data.rules, n).need;
      for (let k = 0; k < need; k++) { v.rect(x + 6 + k * 11, 46, 9, 9, C.INK); v.rect(x + 7 + k * 11, 47, 7, 7, k < this.wins[i] ? C.YELLOW : C.STEEL); }
      say(v, fit(names[i], wide - 6), mid, 160, i === this.slot ? C.YELLOW : SEAT_COLOR[i]);
    }
  }
  draw(v, t) {
    weave(v, t, this.won ? C.NAVY : C.INK, this.won ? C.BLUE : C.NAVY, C.BLACK);
    const [w] = this.best;
    if (this.chars.length > 2) this.#ranking(v);
    else for (const i of [0, 1]) {
      const x = i ? 306 : 78, lost = !this.draw_ && i !== w;
      v.rect(x - 60, 40, 120, 116, C.INK); v.rect(x - 58, 42, 116, 112, lost ? C.DARK : i ? C.MAROON : C.BLUE);
      v.setClip(x - 58, 42, x + 58, 154);
      v.sprite(card(this.chars[i], this.draw_ ? 'set' : lost ? 'lose' : 'win'), x, 160, i ? P2 : P1, { flip: i === 1 });
      if (lost) v.mesh(x - 58, 42, 116, 112, C.INK);
      v.setClip();
      say(v, this.names?.[i] ? this.names[i] : i === this.slot ? `${i + 1}P YOU` : this.mode === 'online' ? namesOf(this.app.data.characters, this.chars)[i] : 'CPU', x, 160, i === this.slot ? C.YELLOW : C.GREY);
      say(v, String(this.wins[i]), W / 2 + (i ? 18 : -18), 92, C.WHITE, 0.5, 2);
    }
    if (this.chars.length === 2) say(v, '-', W / 2, 92, C.GREY, 0.5, 2);
    if (t > 10) v.sprite(big(this.draw_ ? 'DRAW' : this.won ? (this.chars.length > 2 ? 'CHAMPION!' : 'YOU WIN') : 'YOU LOSE', t < 13 ? 44 : 28), W / 2, 22, this.won ? GOLD : STEELY);
    const words = this.draw_ ? this.chars.length > 2 ? 'NOBODY GIVES GROUND.' : 'NEITHER GIVES GROUND.' : quote(this.chars[w], this.chars.filter((_, i) => i !== w), Number(this.seed % 3n));
    if (t > 30) even(words, 44).reduce((left, l, i) => { say(v, l.slice(0, Math.max(0, left)), W / 2, 174 + i * 11, C.CREAM); return left - l.length; }, Math.floor((t - 30) / 2));
    if (t > 60) say(v, `${this.mode !== 'online' ? 'REMATCH' : this.app.room ? 'FIGHT AGAIN' : 'NEXT RIVAL'}? ${told(this.app, 'PRESS START', 'TAP HERE')}  ${t > 240 ? this.count : ''}`, W / 2, 204, t & 16 ? C.YELLOW : C.WHITE);
  }
}

const PROBLEMS = {
  unreachable: ['NO ANSWER', 'THE GAME SERVER DOES NOT ANSWER. IT MAY BE DOWN, OR REFUSE THIS PAGE OR YOUR ADDRESS.'],
  dropped: ['CONNECTION LOST', 'THE LINE TO THE SERVER BROKE.'],
  gone: ['CONNECTION LOST', 'THE SERVER DID NOT COME BACK IN TIME. THE MATCH IS OVER.'],
  bad_token: ['MATCH IS OVER', 'THE FIGHT YOU LEFT HAS ENDED WITHOUT YOU.'],
  replaced: ['MOVED ELSEWHERE', 'THIS MATCH WAS CONTINUED FROM ANOTHER WINDOW.'],
  shutting_down: ['SERVER CLOSED', 'THE SERVER IS SHUTTING DOWN. THE MATCH DOES NOT COUNT. PLEASE TRY AGAIN LATER.'],
  room_full: ['ROOM IS FULL', 'FOUR PLAYERS ARE IN THIS ROOM ALREADY. MAKE A ROOM OF YOUR OWN, OR TRY AGAIN LATER.'],
  queue_full: ['HOUSE IS FULL', 'TOO MANY PLAYERS ARE WAITING. PLEASE TRY AGAIN IN A MINUTE.'],
  bad_room: ['NO SUCH ROOM', 'THE SERVER DOES NOT ACCEPT THIS CODE.'],
  bad_data: ['OLD EDITION', 'THIS PAGE AND THE SERVER USE DIFFERENT FIGHTER DATA. RELOAD THE PAGE.'],
  bad_version: ['OLD EDITION', 'THIS PAGE AND THE SERVER SPEAK DIFFERENT VERSIONS. RELOAD THE PAGE.'],
};
export class Message {
  constructor(app, code) { this.app = app; [this.title, this.body] = PROBLEMS[code] ?? ['SOMETHING BROKE', 'THE SERVER ENDED THE SESSION UNEXPECTEDLY.']; }
  enter() { this.app.audio.stop(); this.app.audio.effect('back'); }
  menu(k) { if (this.t > 15 && ['start', 'ok', 'back'].includes(k)) { this.app.audio.effect('ok'); this.app.go(new Menu(this.app)); } }
  update() { if (this.t > 60 * 30) this.app.go(new Title(this.app)); }
  draw(v, t) {
    weave(v, t >> 2, C.INK, C.BLACK);
    v.sprite(big(this.title, 26), W / 2, 60, HOT);
    wrap(this.body, 38).forEach((l, i) => say(v, l, W / 2, 98 + i * 13, C.WHITE));
    if (t & 32) say(v, told(this.app, 'PRESS START', 'TAP TO GO ON'), W / 2, 180, C.YELLOW);
  }
}

const BRAWL_RULES = [
  ['WHO', '3 OR 4 FRIENDS IN ONE ROOM FIGHT AT'], ['', 'ONCE, EVERYBODY AGAINST EVERYBODY.'],
  ['ROUND', 'THE LAST ONE STANDING WINS IT. AFTER'], ['', '90 SECONDS THE FULLEST HEALTH BAR DOES.'],
  ['MATCH', 'THE FIRST WITH TWO ROUNDS WINS.'],
  ['FACING', 'HOLD LEFT OR RIGHT TO CHOOSE WHOM TO'], ['', 'FACE. A BLOCK GUARDS ONLY THAT SIDE.'],
  ['STRIKE', 'ONE BLOW HITS EVERYBODY IT TOUCHES.'],
  ['FAIR', 'FIVE HITS IN A ROW KNOCK YOU DOWN. YOU'], ['', 'GET UP UNTOUCHABLE, UNTIL YOU ATTACK.'],
  ['OUT', 'WATCH THE REST. YOU ARE BACK WHEN THE'], ['', 'NEXT ROUND BEGINS.'],
];
// chains lists every fighter's combinations, as the data has them.
const MOVE_NAMES = { light_punch: 'L.PUNCH', heavy_punch: 'H.PUNCH', light_kick: 'L.KICK', heavy_kick: 'H.KICK' };
const chains = (characters) => characters.flatMap((c) => c.moves.filter((m) => m.cancel).map((m, i) => [i ? '' : c.name.split(' ')[0].toUpperCase(), `${MOVE_NAMES[m.id]}, THEN ${m.cancel.into.map((k) => MOVE_NAMES[k]).join(' OR ')}${m.cancel.on === 'hit' ? ' *' : ''}`]));
const PAGES = ['HOW TO PLAY', 'THE FIGHT', 'THE CHAINS', 'THE BRAWL'];
export class HowTo {
  constructor(app, attract = false) { this.app = app; this.attract = attract; this.page = 0; }
  enter(v) { this.v = v; this.who = -1; if (!this.attract) this.app.audio.play('select'); }
  menu(k) {
    const { app } = this;
    if (this.attract) { if (k === 'start' || k === 'ok') { app.audio.effect('start'); app.go(new Menu(app)); } return; }
    if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, 4)); }
    else if (this.page === PAGES.length - 1 && (k === 'ok' || k === 'start')) { app.audio.effect('ok'); app.go(new Menu(app, 4)); }
    else { this.page = Math.max(0, Math.min(PAGES.length - 1, this.page + (k === 'left' || k === 'up' ? -1 : 1))); app.audio.effect('move'); }
  }
  update() { if (this.attract) { this.page = Math.min(2, Math.floor(this.t / 420)); if (this.t > 1260) this.app.go(new Title(this.app)); } }
  draw(v, t) {
    weave(v, t >> 1, C.NAVY, C.INK, C.BLACK);
    v.sprite(big(PAGES[this.page], 24), W / 2, 20, STEELY);
    if (this.page === 0) {
      // One fighter works through the list; the line being shown is lit.
      const keys = actionNames(this.app.input), n = Math.floor(t / 70), beat = Math.floor((t % 70) / 9), who = (Math.floor(n / 6) + 2) % ROSTER.length;
      if (who !== this.who) { this.who = who; loadFighters(v, [who]); }
      const rows = [
        ['lp', ['lp0', 'lp1', 'lp1', 'lp2']], ['hp', ['hp0', 'hp1', 'hp2', 'hp3', 'hp4']], ['lk', ['lk0', 'lk1', 'lk1', 'lk2']],
        ['hk', ['hk0', 'hk1', 'hk2', 'hk3', 'hk4']], ['throw', ['th0', 'th1', 'th1']], ['block', ['block', 'block', 'block', 'block', 'block', 'block']],
      ];
      v.rect(236, 56, 136, 140, C.INK); v.rect(238, 58, 132, 136, C.BLUE);
      for (let y = 58; y < 176; y += 2) v.rect(238, y, 132, 1, C.NAVY);
      v.rect(238, 176, 132, 18, C.BROWN); v.rect(238, 176, 132, 1, C.CREAM);
      v.mesh(262, 180, 64, 8, C.INK);
      person(this, 0, v, who, rows[n % 6][1][beat - 1] ?? `idle${beat % 8}`, 290, 185, P1);
      say(v, this.app.data.characters[who].name, 304, 44, C.CREAM);
      rows.forEach(([a], i) => {
        const y = 60 + i * 23, on = i === n % 6;
        if (on) v.rect(10, y - 5, 218, 18, C.MAROON);
        say(v, ACTION_NAMES[a], 18, y, on ? C.YELLOW : C.WHITE, 0);
        v.rect(158, y - 3, 62, 13, C.INK); v.rect(159, y - 2, 60, 11, C.STEEL); v.rect(159, y - 2, 60, 1, C.WHITE);
        say(v, keys[a], 189, y, C.WHITE);
      });
      say(v, told(this.app, this.attract ? 'PRESS START' : 'RIGHT: NEXT PAGE', 'TAP TO GO ON'), W / 2, 208, C.GREY);
      return;
    }
    const keys = actionNames(this.app.input);
    const lines = this.page === 3 ? BRAWL_RULES : this.page === 2 ? [
      ['CHAIN', 'PRESS THE NEXT MOVE THE MOMENT A LIGHT'], ['', 'ONE LANDS, AND IT FOLLOWS AT ONCE.'],
      ...chains(this.app.data.characters), ['', '* ONLY IF IT HITS, NOT IF IT IS BLOCKED'],
    ] : [ // at most 40 letters each
      ['MOVE', `${['left', 'right', 'up', 'down'].map((a) => keys[a]).join(' ')}`.slice(0, 40)],
      ['BLOCK', 'CROUCH TO BLOCK A LOW KICK. STAND TO'], ['', 'BLOCK JUMPS AND MAGNUS\'S HEAVY PUNCH.'], ['', 'A BLOCK COSTS A LITTLE HEALTH.'],
      ['THROW', 'BEATS A BLOCK. ANY STRIKE BEATS IT.'], ['ESCAPE', 'PRESS THROW THE MOMENT YOU ARE HELD.'],
      ['CHAIN', 'A LIGHT MOVE THAT LANDS CAN RUN INTO A'], ['', 'HEAVIER ONE. SEE THE NEXT PAGE.'],
      ['ROUND', '60 SECONDS. WIN TWO TO WIN THE MATCH.'], ['', 'AT TIME UP THE FULLER HEALTH BAR WINS.'], ['', 'A DRAWN ROUND IS PLAYED AGAIN.'],
    ];
    const gap = lines.length > 12 ? 10 : 13;
    lines.forEach(([a, b], i) => { say(v, a, 12, 44 + i * gap, C.YELLOW, 0); say(v, b, 68, 44 + i * gap, C.WHITE, 0); });
    say(v, this.page < 3 ? told(this.app, this.page === 1 ? 'F FULL SCREEN  M MUTE  PAD: L THROW R BLOCK' : 'RIGHT: NEXT PAGE', 'TAP TO GO ON') : told(this.app, 'ESC BACK', 'TAP TO GO BACK'), W / 2, 208, C.GREY);
  }
}
export class Options {
  constructor(app) { this.app = app; this.at = 0; this.setting = null; }
  leave() { this.app.input.capture = null; }
  get rows() {
    const o = this.app.options, step = (k, lo, hi) => (d) => { o[k] = Math.max(lo, Math.min(hi, o[k] + d)); };
    return [
      ['SCREEN', LOOKS[o.look], (d) => { o.look = (o.look + d + LOOKS.length) % LOOKS.length; }],
      ['MUSIC', String(o.music), step('music', 0, 10)], ['SOUND', String(o.sound), step('sound', 0, 10)],
      ['FLASH AND SHAKE', o.flash ? 'ON' : 'OFF', () => { o.flash = !o.flash; }],
      ['CPU LEVEL', ['EASY', 'NORMAL', 'HARD', 'MASTER'][o.level], step('level', 0, 3)],
      ['KEYS', o.preset === 'CUSTOM' ? 'CUSTOM' : `TYPE ${o.preset}`, () => { o.preset = o.preset === 'A' ? 'B' : 'A'; o.keys = { ...PRESETS[o.preset] }; }],
      ['SET KEYS', '', null], ['EXIT', '', null],
    ];
  }
  menu(k) {
    if (this.setting !== null) { // keys go to the capture, so this is a gamepad
      if (k === 'back' || k === 'start') { this.app.input.capture = null; this.setting = null; }
      return;
    }
    const { app } = this, { rows } = this, row = rows[this.at];
    if (k === 'up' || k === 'down') { this.at = (this.at + (k === 'up' ? rows.length - 1 : 1)) % rows.length; app.audio.effect('move'); return; }
    if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, 5)); return; }
    if (row[2]) { row[2](k === 'left' ? -1 : 1); app.applyOptions(); app.audio.effect('move'); return; }
    if (k !== 'ok' && k !== 'start') return;
    app.audio.effect('ok');
    if (row[0] === 'EXIT') app.go(new Menu(app, 5)); else this.#setKeys(0, {});
  }
  tap(x, y) { // the left half of a value lowers it
    const i = Math.floor((y - 50) / 15);
    if (this.setting !== null) { this.menu('back'); return; }
    if (i < 0 || i >= this.rows.length) return;
    this.at = i; this.menu(this.rows[i][2] ? (x > 192 && x < 270 ? 'left' : 'right') : 'ok');
  }
  #setKeys(i, keys) {
    this.setting = i; this.partial = keys;
    const { app } = this;
    app.input.capture = (code) => {
      app.input.capture = null;
      if (code === null) { this.setting = null; return; } // cancelled: nothing changes
      if (Object.values(keys).includes(code)) { app.audio.effect('back'); this.#setKeys(i, keys); return; }
      app.audio.effect('ok');
      const next = { ...keys, [ACTIONS[i]]: code };
      if (i + 1 < ACTIONS.length) this.#setKeys(i + 1, next);
      else { app.options.keys = next; app.options.preset = 'CUSTOM'; app.applyOptions(); this.setting = null; }
    };
  }
  draw(v, t) {
    scenery(v, this.app.place ?? 1, 200, t); v.dim = 9;
    v.sprite(big('OPTIONS', 26), W / 2, 22, STEELY);
    panel(v, 52, 42, 280, 142);
    this.rows.forEach(([name, value], i) => { const on = i === this.at; say(v, name, 80, 54 + i * 15, on ? C.YELLOW : C.WHITE, 0); say(v, on && this.rows[i][2] ? `< ${value} >` : value, 312, 54 + i * 15, on ? C.YELLOW : C.CREAM, 1); if (on) say(v, '>', 64, 54 + i * 15, C.YELLOW, 0); });
    const { keys } = this.app.input, k = (a) => keyLabel(keys[a]); // these are the keyboard's settings
    say(v, `PUNCH ${k('lp')} ${k('hp')}  KICK ${k('lk')} ${k('hk')}`, W / 2, 192, C.CREAM); say(v, `THROW ${k('throw')}  BLOCK ${k('block')}`, W / 2, 204, C.CREAM);
    if (this.setting !== null) { panel(v, 82, 78, 220, 60, C.MAROON); say(v, 'PRESS THE KEY FOR', W / 2, 90, C.WHITE); say(v, ACTION_NAMES[ACTIONS[this.setting]], W / 2, 106, C.YELLOW); say(v, 'ESC CANCELS', W / 2, 122, C.GREY); }
  }
}
