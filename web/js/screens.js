// Every screen of the game. A screen has draw(v, t) and may have enter, leave, update and menu;
// t counts 60 Hz ticks since it opened. The app (main.js) switches between them with a fade.
import { H, W } from './gfx.js';
import { stage } from './art/stages.js';
import { STAGE_BASE } from './art/paint.js';
import { portrait } from './art/portraits.js';
import { poseNames, sprite } from './anim.js';
import { ACTIONS, ACTION_NAMES, PRESETS, keyLabel } from './input.js';
import { C, GOLD, HOT, P1, P2, STEELY, big, loadFighters, panel, say, wrap, namesOf } from './ui.js';
import { FightView } from './fight.js';
import { LocalMatch } from './local.js';
import { createBot } from './bot.js';
import { LOOKS } from './crt.js';

const NAMES = ['OSSA', 'BRUG'];
const cards = new Map();
export function card(char, mood = 'set') {
  const k = `${char}${mood}`;
  if (!cards.has(k)) cards.set(k, portrait(char, mood));
  return cards.get(k);
}
const seed64 = () => crypto.getRandomValues(new BigUint64Array(1))[0];

function backdrop(v, i) {
  const s = stage(i);
  s.colors.forEach((c, k) => { v.pal[STAGE_BASE + k] = c; });
  v.setBank(10, s.crowdPalette);
  return s;
}
// weave is a moving pattern of dark diagonal bands, line by line.
function weave(v, t, a, b, c = a) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) v.px[y * W + x] = ((x + y * 2 + (t >> 1)) >> 4) % 3 === 0 ? (y & 1 ? b : c) : a;
}

export class Boot {
  constructor(app) { this.app = app; this.done = 0; this.audio = [0, 1]; }
  enter() {
    const { app } = this;
    this.jobs = [0, 1].flatMap((c) => poseNames(c).map((n) => () => sprite(c, n)));
    this.jobs.push(() => stage(0), () => stage(1), ...[0, 1].flatMap((c) => ['set', 'win', 'lose'].map((m) => () => card(c, m))));
    app.audio.load((n, all) => { this.audio = [n, all]; }).then(() => { this.audio = [1, 1]; });
  }
  update() {
    const until = performance.now() + 10; // draw sprites for most of each frame
    while (this.done < this.jobs.length && performance.now() < until) this.jobs[this.done++]();
    if (this.done < this.jobs.length) return;
    if (this.app.session) this.app.booted(); // a match is running: sound can follow
    else if (this.t > 40 && (this.audio[0] === this.audio[1] || this.t > 600)) this.app.booted();
  }
  draw(v, t) {
    v.clear(C.BLACK);
    const row = (y, name, value, ok) => { say(v, name, 72, y, C.GREY, 0); say(v, value, 312, y, ok ? C.GREEN : C.WHITE, 1); };
    say(v, 'STREET CHAMPION', W / 2, 40, C.YELLOW);
    say(v, 'SYSTEM CHECK', W / 2, 54, C.WHITE);
    row(84, 'RULES', this.app.sim.dataHash.slice(0, 8), true);
    if (t > 8) row(98, 'PICTURES', `${this.done}/${this.jobs.length}`, this.done === this.jobs.length);
    if (t > 16) row(112, 'SOUND', `${this.audio[0]}/${this.audio[1]}`, this.audio[0] === this.audio[1]);
    if (t > 24) for (let i = 0; i < 16; i++) v.rect(72 + i * 15, 140, 15, 12, i);
  }
}

const logo = (v, t) => {
  const drop = (n, from) => (t < n ? from : 0);
  if (t >= 4) v.sprite(big('STREET', t < 7 ? 58 : 36, { slant: 0.25, stretch: 1.12, depth: 4 }), W / 2 - 34 + drop(6, -20), 38, STEELY);
  if (t >= 14) v.sprite(big('CHAMPION', t < 17 ? 70 : 48, { slant: 0.25, stretch: 0.98, depth: 5, gap: 1.2 }), W / 2 + 2, 82, t < 20 && t & 2 ? HOT : GOLD);
};

export class Title {
  constructor(app) { this.app = app; }
  enter(v) { this.stage = backdrop(v, 0); loadFighters(v, [0, 1]); this.app.audio.play('title'); }
  menu(k) { if (k === 'start' || k === 'ok') { this.app.audio.effect('start'); this.app.go(new Menu(this.app)); } }
  update() { if (this.t > 60 * 14) this.app.go(this.app.attract++ % 2 ? new HowTo(this.app, true) : new Demo(this.app)); }
  draw(v, t) {
    this.stage.animate(v.pal, t);
    this.stage.draw(v, 208 + Math.sin(t * 0.005) * 150, t, false);
    if (t === 14 && this.app.options.flash) v.whiten = 8;
    const i = Math.floor(t / 7) % 6;
    v.sprite(sprite(0, `idle${i}`), 92, 200, P1); v.sprite(sprite(1, `idle${(i + 3) % 6}`), 292, 200, P2, { flip: true });
    logo(v, t);
    if (t > 40 && t & 32) say(v, 'PRESS START', W / 2, 150, C.WHITE);
    if (t > 40) say(v, 'ENTER KEY OR GAMEPAD START', W / 2, 211, C.CREAM);
  }
}

export class Menu {
  constructor(app, at = 0) { this.app = app; this.at = at; }
  enter(v) { this.stage = backdrop(v, 1); this.app.audio.play('title'); }
  get items() {
    const { app } = this;
    return [
      ['VERSUS', 'FIGHT ANOTHER PLAYER ONLINE', () => new Select(app, 'online')],
      ['PRACTICE', 'FIGHT THE COMPUTER', () => new Select(app, 'practice')],
      ['HOW TO PLAY', 'MOVES AND RULES', () => new HowTo(app)],
      ['OPTIONS', 'PICTURE, SOUND AND KEYS', () => new Options(app)],
    ];
  }
  menu(k) {
    const n = this.items.length, { audio } = this.app;
    if (k === 'up' || k === 'down') { this.at = (this.at + (k === 'up' ? n - 1 : 1)) % n; audio.effect('move'); }
    else if (k === 'ok' || k === 'start') { audio.effect('ok'); this.app.go(this.items[this.at][2]()); }
    else if (k === 'back') { audio.effect('back'); this.app.go(new Title(this.app)); }
  }
  draw(v, t) {
    this.stage.animate(v.pal, t); this.stage.draw(v, 200 + Math.sin(t * 0.002) * 180, t, false); // a sweep, without a jump at its end
    v.dim = 9;
    v.sprite(big('SELECT MODE', 26), W / 2, 34, STEELY);
    this.items.forEach(([name], i) => {
      const on = i === this.at, y = 68 + i * 30;
      if (on) { v.rect(84, y - 4, 216, 26, C.INK); v.rect(86, y - 2, 212, 22, t & 16 ? C.MAROON : C.NAVY); }
      v.sprite(big(name, 16, { depth: 1, slant: 0.15 }), W / 2, y + 9, on ? GOLD : STEELY);
    });
    say(v, this.items[this.at][1], W / 2, 200, C.CREAM);
  }
}

// Bars on the select screen are read from the fighters' data.
function traits(c) {
  const moves = c.moves, dmg = Math.max(...moves.map((m) => m.damage)), reach = Math.max(...moves.flatMap((m) => m.frames.flatMap((f) => (f.hit ?? []).map((h) => h[0] + h[2]))));
  return [['POWER', (dmg - 90) / 70], ['SPEED', (c.walk_forward - 400) / 360], ['REACH', (reach - 40) / 36], ['STAMINA', (c.health - 700) / 460]];
}

export class Select {
  constructor(app, mode) { this.app = app; this.mode = mode; this.at = app.lastChar ?? 0; this.stageOf = 0; this.picked = [0, 0]; this.lock = 0; }
  enter(v) { loadFighters(v, [0, 1]); this.app.audio.play('select'); this.v = v; }
  menu(k) {
    if (this.lock) return;
    const { audio } = this.app;
    if (k === 'left' || k === 'right') { this.at = 1 - this.at; audio.effect('move'); this.changed = this.t; }
    else if (k === 'ok' || k === 'start') { audio.effect('ok'); this.picked[this.stageOf] = this.at; this.lock = this.t + 1; }
    else if (k === 'back') { audio.effect('back'); if (this.stageOf) { this.stageOf = 0; this.at = this.picked[0]; } else this.app.go(new Menu(this.app, this.mode === 'online' ? 0 : 1)); }
  }
  update() {
    if (!this.lock || this.t - this.lock < 34) return;
    this.lock = 0;
    const { app } = this;
    if (this.mode === 'online') { app.lastChar = this.picked[0]; app.go(new Queue(app, this.picked[0])); }
    else if (this.stageOf === 0) { app.lastChar = this.picked[0]; this.stageOf = 1; this.at = 1 - this.at; this.changed = this.t; }
    else app.go(new Versus(app, [...this.picked]));
  }
  draw(v, t) {
    weave(v, t, C.NAVY, C.INK, C.BLACK);
    v.sprite(big(this.stageOf ? 'CHOOSE A RIVAL' : 'CHOOSE A FIGHTER', 19), 146, 18, STEELY);
    const c = this.app.data.characters[this.at], bank = this.at ? P2 : P1, flash = this.lock && this.t - this.lock < 4 && this.app.options.flash; // once: quick repeats can harm
    const slide = Math.max(0, 8 - (this.t - (this.changed ?? -9))) * 12;
    v.rect(10, 38, 128, 134, C.INK); v.rect(12, 40, 124, 130, this.at ? C.MAROON : C.BLUE);
    v.setClip(12, 40, 136, 170);
    for (let y = 40; y < 170; y += 2) v.rect(12, y, 124, 1, this.at ? C.INK : C.NAVY);
    v.sprite(card(this.at, this.lock ? 'win' : 'set'), 74 - slide, 170, bank, { solid: flash ? C.WHITE : -1 });
    v.setClip();
    // The two cells with their cursor.
    for (const i of [0, 1]) {
      const x = 153 + i * 58, on = i === this.at;
      v.rect(x - 3, 43, 54, 50, on ? (t & 8 ? C.YELLOW : C.WHITE) : C.INK); v.rect(x, 46, 48, 44, i ? C.MAROON : C.BLUE);
      v.setClip(x, 46, x + 48, 90); v.sprite(card(i), x + 22, 142, i ? P2 : P1); v.setClip();
      if (!on) v.mesh(x, 46, 48, 44, C.INK);
      say(v, NAMES[i], x + 24, 97, on ? C.YELLOW : C.GREY);
      if (on) say(v, this.stageOf ? 'CPU' : 'YOU', x + 24, 34, C.YELLOW);
    }
    const pose = this.lock ? 'win1' : `idle${Math.floor(t / 7) % 6}`;
    v.mesh(300, 90, 60, 8, C.INK); v.sprite(sprite(this.at, pose), 328, 95, bank, { flip: true });
    v.sprite(big(c.name.toUpperCase(), 18, { depth: 1 }), 260, 118, GOLD);
    traits(c).forEach(([name, val], i) => {
      const y = 134 + i * 10, n = Math.round(Math.max(0.15, Math.min(1, val)) * 12);
      say(v, name, 150, y, C.CREAM, 0);
      for (let k = 0; k < 12; k++) v.rect(216 + k * 12, y, 10, 7, k < n ? (k > 8 ? C.ORANGE : C.YELLOW) : C.DARK);
    });
    wrap(c.blurb, 44).forEach((line, i) => say(v, line, W / 2, 182 + i * 11, C.WHITE));
    say(v, 'LEFT/RIGHT CHOOSE   START ACCEPT', W / 2, 212, C.GREY);
  }
}

// afterMatch is the screen that follows a match which is over.
export function afterMatch(app, match, mode) {
  const r = match.result;
  if (!r) return new Menu(app);
  if (r.reason !== 0) return new Message(app, r.reason === 1 ? 'shutting_down' : 'internal');
  return new Result(app, { result: r.result, slot: match.slot, chars: match.chars, seed: match.seed, mode, wins: match.confirmed.p.map((p) => p.wins) });
}

export class Queue {
  constructor(app, char) { this.app = app; this.char = char; }
  enter(v) { loadFighters(v, [this.char, this.char]); this.app.audio.play('select'); this.session = this.app.connect(this.char); }
  menu(k) { if (k === 'back') { this.app.audio.effect('back'); this.session.leave(); this.app.go(new Select(this.app, 'online')); } }
  update() {
    const s = this.session;
    if (s.status === 'playing') this.app.go(new Fight(this.app, s, 'online'), true);
    else if (s.status === 'failed') this.app.go(new Message(this.app, s.failure));
    else if (s.status === 'over' && s.result) this.app.go(afterMatch(this.app, s, 'online')); // it was played while the tab was hidden
  }
  draw(v, t) {
    weave(v, t, C.INK, C.NAVY, C.BLACK);
    v.sprite(big(this.session?.status === 'connecting' ? 'CONNECTING' : 'WAITING FOR A RIVAL', 20), W / 2, 34, STEELY);
    for (let y = 0; y < 6; y++) v.rect(60 - y * 4, 186 + y, 264 + y * 8, 1, y % 2 ? C.BROWN : C.MAROON);
    v.sprite(sprite(this.char, `idle${Math.floor(t / 7) % 6}`), 116, 186, P1);
    // A lead line drops and comes up again while the harbour is searched.
    const d = Math.abs(((t * 0.7) % 120) - 60);
    v.rect(262, 60, 1, 50 + d, C.CREAM); for (let y = 66; y < 110 + d; y += 12) v.rect(261, y, 3, 2, C.RED);
    v.rect(259, 110 + d, 7, 10, C.STEEL); v.rect(260, 110 + d, 2, 10, C.GREY); v.rect(246, 56, 34, 5, C.BROWN); v.rect(246, 56, 34, 1, C.CREAM);
    const s = Math.floor(t / 60);
    say(v, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 262, 192, C.YELLOW);
    say(v, 'THE FIGHT STARTS AS SOON AS ONE ARRIVES', W / 2, 204, C.CREAM); say(v, 'ESC TO LEAVE', W / 2, 214, C.GREY);
  }
}

export class Versus {
  constructor(app, chars) { this.app = app; this.chars = chars; }
  enter(v) { loadFighters(v, this.chars); this.app.audio.play('versus'); }
  menu(k) { if ((k === 'start' || k === 'ok') && this.t > 20) this.next(); }
  update() { if (this.t > 170) this.next(); }
  next() {
    if (this.left) return;
    this.left = true;
    const { app, chars } = this, bot = createBot(app.options.level);
    const match = new LocalMatch({ sim: app.sim, chars, seed: seed64(), players: [() => app.input.sample(), bot] });
    app.go(new Fight(app, match, 'practice'));
  }
  draw(v, t) {
    const { chars, app } = this, names = namesOf(app.data.characters, chars);
    for (let y = 0; y < H; y++) { const cut = Math.round(192 + (112 - y) * 0.35), k = ((y + t * 3) >> 3) % 4 === 0; v.rect(0, y, cut, 1, k ? C.BLUE : C.NAVY); v.rect(cut, y, W - cut, 1, k ? C.RED : C.MAROON); v.rect(cut - 1, y, 3, 1, C.CREAM); }
    for (const i of [0, 1]) {
      const x = i ? 292 : 92, off = Math.max(0, 12 - t) * 22 * (i ? 1 : -1);
      v.sprite(card(chars[i]), x + off, 184, i ? P2 : P1, { flip: i === 1 });
      v.sprite(big(names[i], chars[0] === chars[1] ? 14 : 17, { depth: 2 }), x + off, 200, i ? HOT : GOLD);
    }
    if (t > 16) v.sprite(big('VS', t < 19 ? 100 : 60), W / 2, 96, GOLD);
    if (t === 16 && app.options.flash) v.whiten = 10;
  }
}

export class Fight {
  constructor(app, match, mode) { this.app = app; this.match = match; this.mode = mode; }
  enter(v) {
    const { match, app, mode } = this;
    app.input.clearPresses();
    this.view = new FightView({ match, data: app.data, audio: mode === 'demo' ? { effect() {} } : app.audio, options: app.options, mode, cards: match.chars.map((c) => card(c)) });
    this.view.loadPalette(v);
    if (mode !== 'demo') app.audio.play(this.view.song);
    this.pause = null;
  }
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
  #open() { this.pause = 0; this.app.audio.effect('back'); if (this.mode === 'practice') this.match.paused = true; }
  #close() { this.pause = null; this.match.paused = false; this.app.input.clearPresses(); }
  get items() {
    const { app } = this, quit = () => { this.match.leave(); app.go(new Menu(app, this.mode === 'online' ? 0 : 1)); };
    if (this.mode === 'online') return [['FIGHT ON', () => this.#close()], ['GIVE UP', quit]];
    return [['RESUME', () => this.#close()], [`SHOW BOXES ${this.view.boxes ? 'ON' : 'OFF'}`, () => { this.view.boxes = !this.view.boxes; }], ['QUIT', quit]];
  }
  update(now) {
    const { match, app } = this;
    if (match.status === 'failed') { app.go(new Message(app, match.failure)); return; }
    const state = match.view(now);
    if (!match.paused) this.view.update(state);
    if (match.status === 'over' && !this.over) {
      this.over = true;
      app.go(this.mode === 'demo' ? new Title(app) : afterMatch(app, match, this.mode));
    }
    if (this.mode === 'demo' && this.t > 60 * 32) app.go(new Title(app));
  }
  draw(v) {
    this.view.draw(v);
    if (this.pause === null) return;
    const { items } = this, h = 40 + items.length * 14;
    if (this.mode === 'practice') v.mesh(0, 0, W, H, C.INK);
    panel(v, 112, 74, 160, h);
    say(v, this.mode === 'online' ? 'LEAVE THE MATCH?' : 'PAUSE', W / 2, 84, C.YELLOW);
    items.forEach(([name], i) => { say(v, name, W / 2, 102 + i * 14, i === this.pause ? C.WHITE : C.GREY); if (i === this.pause) say(v, '>', 122, 102 + i * 14, C.YELLOW, 0); });
  }
}

export class Demo extends Fight {
  constructor(app) {
    const n = app.attract, chars = [[0, 1], [1, 0], [0, 0], [1, 1]][(n >> 1) % 4];
    super(app, new LocalMatch({ sim: app.sim, chars, seed: BigInt(n >> 1), players: [createBot(2), createBot(2)] }), 'demo');
  }
}

const QUOTES = [
  ['I MEASURED YOU TWICE. ONCE WAS ENOUGH.', 'THE TIDE TURNS ON SCHEDULE. SO DO I.', 'KEEP TO THE SHALLOWS UNTIL YOU CAN SWIM.'],
  ['A GOOD CANDLE BURNS SLOWLY. YOU DID NOT.', 'WAX SETS HARD. SO DO MY HANDS.', 'COME BACK WHEN YOUR WICK IS LONGER.'],
];
export class Result {
  constructor(app, info) { this.app = app; Object.assign(this, info); this.won = this.result === this.slot + 1; this.draw_ = this.result === 3; this.count = 9; }
  enter(v) { loadFighters(v, this.chars); this.app.audio.play(this.won ? 'win' : 'lose'); }
  menu(k) {
    if (this.t < 50) return;
    const { app } = this;
    if (k === 'start' || k === 'ok') { app.audio.effect('start'); app.go(this.mode === 'online' ? new Queue(app, this.chars[this.slot]) : new Versus(app, this.chars)); }
    else if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, this.mode === 'online' ? 0 : 1)); }
  }
  update() {
    const left = 9 - Math.floor(Math.max(0, this.t - 240) / 60);
    if (left !== this.count && left >= 0) { this.count = left; this.app.audio.effect('tick'); }
    if (left < 0) this.app.go(new Title(this.app));
  }
  draw(v, t) {
    weave(v, t, this.won ? C.NAVY : C.INK, this.won ? C.BLUE : C.NAVY, C.BLACK);
    const w = this.result === 2 ? 1 : 0;
    for (const i of [0, 1]) {
      const x = i ? 306 : 78, lost = !this.draw_ && i !== w;
      v.rect(x - 60, 40, 120, 116, C.INK); v.rect(x - 58, 42, 116, 112, lost ? C.DARK : i ? C.MAROON : C.BLUE);
      v.setClip(x - 58, 42, x + 58, 154);
      v.sprite(card(this.chars[i], this.draw_ ? 'set' : lost ? 'lose' : 'win'), x, 160, i ? P2 : P1, { flip: i === 1 });
      if (lost) v.mesh(x - 58, 42, 116, 112, C.INK);
      v.setClip();
      say(v, i === this.slot ? `${i + 1}P YOU` : this.mode === 'online' ? `${i + 1}P` : 'CPU', x, 160, i === this.slot ? C.YELLOW : C.GREY);
      say(v, String(this.wins[i]), W / 2 + (i ? 18 : -18), 92, C.WHITE, 0.5, 2);
    }
    say(v, '-', W / 2, 92, C.GREY, 0.5, 2);
    if (t > 10) v.sprite(big(this.draw_ ? 'DRAW' : this.won ? 'YOU WIN' : 'YOU LOSE', t < 13 ? 44 : 28), W / 2, 22, this.won ? GOLD : STEELY);
    const quote = this.draw_ ? 'NEITHER GIVES GROUND.' : QUOTES[this.chars[w]][Number(this.seed % 3n)];
    if (t > 30) wrap(quote.slice(0, Math.floor((t - 30) / 2)), 44).forEach((l, i) => say(v, l, W / 2, 174 + i * 11, C.CREAM));
    if (t > 60) say(v, `${this.mode === 'online' ? 'NEXT RIVAL' : 'REMATCH'}? PRESS START  ${t > 240 ? this.count : ''}`, W / 2, 204, t & 16 ? C.YELLOW : C.WHITE);
  }
}

const PROBLEMS = {
  unreachable: ['NO ANSWER', 'THE GAME SERVER DOES NOT ANSWER. IT MAY BE DOWN, OR REFUSE THIS PAGE OR YOUR ADDRESS.'],
  dropped: ['CONNECTION LOST', 'THE LINE TO THE SERVER BROKE.'],
  gone: ['CONNECTION LOST', 'THE SERVER DID NOT COME BACK IN TIME. THE MATCH IS OVER.'],
  bad_token: ['MATCH IS OVER', 'THE FIGHT YOU LEFT HAS ENDED WITHOUT YOU.'],
  replaced: ['MOVED ELSEWHERE', 'THIS MATCH WAS CONTINUED FROM ANOTHER WINDOW.'],
  shutting_down: ['SERVER CLOSED', 'THE SERVER IS SHUTTING DOWN. THE MATCH DOES NOT COUNT. PLEASE TRY AGAIN LATER.'],
  queue_full: ['HOUSE IS FULL', 'TOO MANY PLAYERS ARE WAITING. PLEASE TRY AGAIN IN A MINUTE.'],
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
    if (t & 32) say(v, 'PRESS START', W / 2, 180, C.YELLOW);
  }
}

export class HowTo {
  constructor(app, attract = false) { this.app = app; this.attract = attract; this.page = 0; }
  enter(v) { loadFighters(v, [0, 1]); if (!this.attract) this.app.audio.play('select'); }
  menu(k) {
    const { app } = this;
    if (this.attract) { if (k === 'start' || k === 'ok') { app.audio.effect('start'); app.go(new Menu(app)); } return; }
    if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, 2)); }
    else if (this.page === 1 && (k === 'ok' || k === 'start')) { app.audio.effect('ok'); app.go(new Menu(app, 2)); }
    else { this.page = k === 'left' || k === 'up' ? 0 : 1; app.audio.effect('move'); }
  }
  update() { if (this.attract) { this.page = this.t > 420 ? 1 : 0; if (this.t > 840) this.app.go(new Title(this.app)); } }
  draw(v, t) {
    weave(v, t >> 1, C.NAVY, C.INK, C.BLACK);
    v.sprite(big(this.page ? 'THE FIGHT' : 'HOW TO PLAY', 24), W / 2, 20, STEELY);
    if (this.page === 0) {
      // One fighter works through the list; the line being shown is lit.
      const { keys } = this.app.input, n = Math.floor(t / 70), beat = Math.floor((t % 70) / 9), who = Math.floor(n / 6) % 2;
      const rows = [
        ['lp', ['lp0', 'lp1', 'lp1', 'lp2']], ['hp', ['hp0', 'hp1', 'hp2', 'hp3', 'hp4']], ['lk', ['lk0', 'lk1', 'lk1', 'lk2']],
        ['hk', ['hk0', 'hk1', 'hk2', 'hk3', 'hk4']], ['throw', ['th0', 'th1', 'th1']], ['block', ['block', 'block', 'block', 'block', 'block', 'block']],
      ];
      v.rect(236, 56, 136, 140, C.INK); v.rect(238, 58, 132, 136, who ? C.MAROON : C.BLUE);
      for (let y = 58; y < 176; y += 2) v.rect(238, y, 132, 1, C.NAVY);
      v.rect(238, 176, 132, 18, C.BROWN); v.rect(238, 176, 132, 1, C.CREAM);
      v.mesh(262, 180, 64, 8, C.INK);
      v.sprite(sprite(who, rows[n % 6][1][beat - 1] ?? `idle${beat % 6}`), 290, 185, who ? P2 : P1);
      rows.forEach(([a], i) => {
        const y = 60 + i * 23, on = i === n % 6;
        if (on) v.rect(10, y - 5, 218, 18, C.MAROON);
        say(v, ACTION_NAMES[a], 18, y, on ? C.YELLOW : C.WHITE, 0);
        v.rect(158, y - 3, 62, 13, C.INK); v.rect(159, y - 2, 60, 11, C.STEEL); v.rect(159, y - 2, 60, 1, C.WHITE);
        say(v, keyLabel(keys[a]), 189, y, C.WHITE);
      });
      say(v, this.attract ? 'PRESS START' : 'RIGHT: NEXT PAGE', W / 2, 208, C.GREY);
      return;
    }
    const { keys } = this.app.input;
    const lines = [ // at most 40 letters each
      ['MOVE', `${['left', 'right', 'up', 'down'].map((a) => keyLabel(keys[a])).join(' ')}`.slice(0, 40)],
      ['BLOCK', 'CROUCH TO BLOCK A LOW KICK. STAND TO'], ['', 'BLOCK JUMPS AND BRUG\'S HEAVY PUNCH.'], ['', 'A BLOCK COSTS A LITTLE HEALTH.'],
      ['THROW', 'BEATS A BLOCK. ANY STRIKE BEATS IT.'], ['ESCAPE', 'PRESS THROW THE MOMENT YOU ARE HELD.'],
      ['CHAIN', 'OSSA: L.PUNCH, H.PUNCH OR H.KICK'], ['', 'OSSA: L.KICK, H.PUNCH - IF IT HITS'], ['', 'BRUG: L.PUNCH, H.KICK'],
      ['ROUND', '60 SECONDS. WIN TWO TO WIN THE MATCH.'], ['', 'AT TIME UP THE FULLER HEALTH BAR WINS.'], ['', 'A DRAWN ROUND IS PLAYED AGAIN.'],
    ];
    lines.forEach(([a, b], i) => { say(v, a, 12, 44 + i * 13, C.YELLOW, 0); say(v, b, 68, 44 + i * 13, C.WHITE, 0); });
    say(v, 'F FULL SCREEN  M MUTE  PAD: L THROW R BLOCK', W / 2, 208, C.GREY);
  }
}
export class Options {
  constructor(app) { this.app = app; this.at = 0; this.setting = null; }
  enter(v) { this.stage = backdrop(v, 1); }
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
    if (k === 'back') { app.audio.effect('back'); app.go(new Menu(app, 3)); return; }
    if (row[2]) { row[2](k === 'left' ? -1 : 1); app.applyOptions(); app.audio.effect('move'); return; }
    if (k !== 'ok' && k !== 'start') return;
    app.audio.effect('ok');
    if (row[0] === 'EXIT') app.go(new Menu(app, 3)); else this.#setKeys(0, {});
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
    this.stage.animate(v.pal, t); this.stage.draw(v, 200, t, false); v.dim = 9;
    v.sprite(big('OPTIONS', 26), W / 2, 22, STEELY);
    panel(v, 52, 42, 280, 142);
    this.rows.forEach(([name, value], i) => { const on = i === this.at; say(v, name, 80, 54 + i * 15, on ? C.YELLOW : C.WHITE, 0); say(v, on && this.rows[i][2] ? `< ${value} >` : value, 312, 54 + i * 15, on ? C.YELLOW : C.CREAM, 1); if (on) say(v, '>', 64, 54 + i * 15, C.YELLOW, 0); });
    const { keys } = this.app.input;
    say(v, `PUNCH ${keyLabel(keys.lp)} ${keyLabel(keys.hp)}  KICK ${keyLabel(keys.lk)} ${keyLabel(keys.hk)}`, W / 2, 192, C.CREAM); say(v, `THROW ${keyLabel(keys.throw)}  BLOCK ${keyLabel(keys.block)}`, W / 2, 204, C.CREAM);
    if (this.setting !== null) { panel(v, 82, 78, 220, 60, C.MAROON); say(v, 'PRESS THE KEY FOR', W / 2, 90, C.WHITE); say(v, ACTION_NAMES[ACTIONS[this.setting]], W / 2, 106, C.YELLOW); say(v, 'ESC CANCELS', W / 2, 122, C.GREY); }
  }
}
