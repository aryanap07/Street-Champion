// Start-up and the main loop.
import { Video } from './gfx.js';
import { Governor, Tube } from './crt.js';
import { Audio } from './audio.js';
import { ACTIONS, Input, PRESETS } from './input.js';
import { cleanName, cleanRoom, invitation, invitedTo } from './proto.js';
import { Session, interrupted, tokenStore } from './session.js';
import { ROSTER, loadSim } from './sim.js';
import { bakeAhead } from './anim.js';
import { C, loadPalettes, say } from './ui.js';
import { Boot, Fight, Message, Select, Title, afterMatch, prepare, waitingRoom } from './screens.js';
import { Touch } from './touch.js';
import { SERVER } from '../config.js';

const OPTIONS_KEY = 'streetchampion.options', ROOM_KEY = 'streetchampion.room', WAIT_KEY = 'streetchampion.waiting';
const TICK = 1000 / 60;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// serverURL picks the game server: config.js, else the one the page came from. On this machine
// ?server= may name another, as play.mjs does, which serves the page itself. Elsewhere ?server= is
// ignored, so a link cannot send players to a stranger's server.
export function serverURL(location, configured) {
  const wanted = new URLSearchParams(location.search).get('server');
  if (wanted && LOOPBACK.has(location.hostname)) {
    const u = new URL(wanted);
    if (u.protocol === 'ws:' && LOOPBACK.has(u.hostname)) return u.href;
  }
  if (configured) return configured;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function loadOptions() {
  const o = { look: 0, music: 7, sound: 8, level: 1, name: '', taught: false, matches: 0, preset: 'A', keys: { ...PRESETS.A }, flash: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const s = JSON.parse(localStorage.getItem(OPTIONS_KEY));
    for (const [k, hi] of [['look', 2], ['music', 10], ['sound', 10], ['level', 3], ['matches', 9]]) if (Number.isInteger(s[k]) && s[k] >= 0 && s[k] <= hi) o[k] = s[k];
    for (const k of ['flash', 'taught']) if (typeof s[k] === 'boolean') o[k] = s[k];
    if (typeof s.name === 'string') o.name = cleanName(s.name);
    if (ACTIONS.every((a) => typeof s.keys?.[a] === 'string')) { o.keys = Object.fromEntries(ACTIONS.map((a) => [a, s.keys[a]])); o.preset = ['A', 'B'].includes(s.preset) ? s.preset : 'CUSTOM'; }
  } catch { /* nothing saved yet, or unreadable: the defaults stand */ }
  return o;
}

class App {
  constructor(canvas, pad, sim, data) {
    Object.assign(this, { sim, data });
    this.video = new Video();
    this.tube = new Tube(canvas);
    this.audio = new Audio();
    this.options = loadOptions();
    this.input = new Input(this.options.keys);
    this.input.attach(window);
    this.input.anyKey = () => this.audio.unlock();
    this.touch = new Touch(this, pad);
    let storage = null;
    try { storage = sessionStorage; } catch { /* blocked: a reload cannot return to a match */ }
    this.storage = storage; this.store = tokenStore(storage);
    this.room = '';                          // the private room to play in, or '' for anyone
    try { this.room = cleanRoom(storage.getItem(ROOM_KEY) ?? ''); } catch { /* none */ }
    this.invite = invitedTo(location.hash);  // a friend's link
    // Phones often throw a page away while its owner sends the link from another app. The page
    // then starts anew and goes back to waiting with this fighter.
    this.waited = null;
    try { const c = storage.getItem(WAIT_KEY); if (/^\d$/.test(c) && c < ROSTER.length) this.waited = Number(c); } catch { /* none */ }
    this.url = serverURL(window.location, SERVER);
    this.attract = 0;
    this.session = null;
    this.fade = 16; this.next = null; this.ticks = 0;
    this.applyOptions();
    loadPalettes(this.video);
    // A match that a reload interrupted is taken up at once, because being away too long costs the
    // round. Pictures are drawn meanwhile.
    if (!this.newSession().resume()) this.session = null;
    this.#open(new Boot(this));
  }

  applyOptions() {
    const o = this.options;
    this.tube.look = o.look;
    this.audio.setLevels(this.muted ? { music: 0, sound: 0 } : { music: o.music, sound: o.sound });
    this.input.keys = { ...o.keys };
    try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(o)); } catch { /* storage is blocked: options last for this visit */ }
  }

  get link() { return invitation(location, this.room); }
  // enterRoom says who to play next. Kept over a reload, so a rematch finds the same friend.
  enterRoom(room) {
    this.room = room; this.invite = '';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    this.#remember(ROOM_KEY, room);
  }
  #remember(key, value) { try { if (value) this.storage.setItem(key, value); else this.storage.removeItem(key); } catch { /* storage is blocked */ } }

  // tap is a click or a touch on the picture. It runs inside the browser's event, because sharing
  // and copying are allowed only there.
  tap(x, y) {
    if (this.next || this.fade > 8) return;
    if (this.screen.tap) this.screen.tap(x, y); else this.input.press('start');
  }
  full() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.()?.catch(() => { /* refused: stays a window */ }); }

  // A phone would switch its screen off while its owner waits for a rival.
  // The browser takes the lock back whenever the page is hidden.
  async #keepAwake(on) {
    this.awake = on;
    try {
      if (on && (!this.lock || this.lock.released)) this.lock = await navigator.wakeLock.request('screen');
      if (!this.awake) { await this.lock?.release(); this.lock = null; }
    } catch { /* not offered, or refused */ }
  }
  shown(visible) {
    if (visible) { if (this.awake) this.#keepAwake(true); this.session?.pump(); } else { this.input.releaseAll(); this.touch.release(); }
  }

  newSession() {
    this.session?.leave();
    this.session = new Session({ sim: this.sim, url: this.url, store: this.store, name: this.options.name, room: this.room, sample: () => ((this.screen?.pause ?? null) === null ? this.input.sample() : { buttons: 0, move: 0 }) });
    return this.session;
  }
  connect(char) { this.#remember(WAIT_KEY, String(char)); const s = this.newSession(); s.join(this.data.characters[char].id); return s; }

  booted() {
    if (this.ready) return;
    this.ready = true;
    if (this.session) this.go(new Resume(this, this.session), true);
    else this.go(this.waited !== null && !this.invite ? waitingRoom(this, this.waited) : new Title(this));
  }

  go(screen, cut = false) {
    if (this.next && !cut) return;
    this.next = screen;
    if (cut) this.fade = 16;
  }
  #open(screen) {
    this.screen?.leave?.();
    this.screen = screen; this.next = null; screen.t = 0;
    const v = this.video;
    v.ox = v.oy = v.whiten = v.dim = 0; v.setClip();
    this.input.takeMenu();
    this.touch.glow = null;
    this.#keepAwake(Boolean(screen.online));
    if (this.ready && !screen.waiting) this.#remember(WAIT_KEY, '');
    if (this.ready && screen instanceof Select) prepare(2000); // it shows every place; the picture is black now
    screen.enter?.(v);
  }

  tick(now) {
    this.ticks++;
    if (this.ready && !this.prepared && this.ticks % 30 === 0 && !(this.screen instanceof Fight || this.screen instanceof Resume)) this.prepared = prepare(0); // one at a time, where a pause does not matter
    if (this.next) { this.fade = Math.min(16, this.fade + 2); if (this.fade === 16) this.#open(this.next); } else if (this.fade > 0) this.fade -= 2;
    const { screen } = this, menu = this.input.takeMenu();
    screen.t++;
    if (!this.next) for (const k of menu) { screen.menu?.(k === 'escape' && !(screen instanceof Fight) ? 'back' : k); if (this.next) break; }
    screen.update?.(now);
  }
  draw() {
    const v = this.video;
    v.whiten = v.dim = 0;
    this.screen.draw(v, this.screen.t);
    v.fade = this.fade;
    this.tube.show(v.present());
    this.touch.draw(this.ticks);
  }
}

// Resume waits for the server to give the seat back after a reload.
class Resume {
  constructor(app, session) { this.app = app; this.session = session; }
  menu(k) { if (k === 'back') { this.session.leave(); this.app.go(new Title(this.app)); } }
  update() {
    const s = this.session;
    if (s.status === 'playing' && s.confirmed) this.app.go(new Fight(this.app, s, 'online'), true);
    else if (s.status === 'over') this.app.go(afterMatch(this.app, s, 'online'));
    else if (s.status === 'failed') this.app.go(new Message(this.app, s.failure));
  }
  draw(v, t) { v.clear(C.BLACK); if (t & 16) say(v, 'RETURNING TO YOUR MATCH', 192, 108, C.YELLOW); }
}

async function main() {
  const canvas = document.getElementById('screen'), pad = document.getElementById('pad'), note = document.getElementById('note');
  const get = async (path, how) => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return how(r); };
  // A module is compiled while it arrives, if the server calls it by its name.
  const compile = async (r) => (WebAssembly.compileStreaming && r.headers.get('content-type') === 'application/wasm' ? WebAssembly.compileStreaming(r) : WebAssembly.compile(await r.arrayBuffer()));
  try {
    bakeAhead();
    let arrived = false;
    const files = Promise.all([get('sim.wasm', compile), ...['rules', ...ROSTER].map((n) => get(`data/${n}.json`, (r) => r.json()))]).finally(() => { arrived = true; });
    files.catch(() => { /* reported below */ });
    while (!arrived && !interrupted() && !prepare(8)) await new Promise((r) => { setTimeout(r, 0); }); // draw while the line is busy, unless a match is waiting
    const [wasm, rules, ...characters] = await files;
    const app = new App(canvas, pad, await loadSim(wasm), { rules, characters });
    note.remove();
    // The worker's beat also calls a player back whose rival arrives while the tab is hidden.
    let called = null, here = 0;
    const pulse = () => {
      const { session } = app;
      session?.pump();
      const there = session?.lobby?.members.length ?? 0;
      if (document.hidden && there > here) { document.title = `${there} ARE HERE - Street Champion`; app.audio.effect('bell'); }
      here = there;
      if (document.hidden && session?.status === 'playing' && called !== session) { called = session; document.title = 'FIGHT! - Street Champion'; app.audio.effect('bell'); }
    };
    document.addEventListener('visibilitychange', () => { document.title = 'Street Champion'; app.shown(!document.hidden); });
    try { new Worker(new URL('./pulse-worker.js', import.meta.url)).onmessage = pulse; } catch { setInterval(pulse, 25); }
    addEventListener('keydown', (e) => { // shortcuts, unless the player fights with these keys
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || app.input.capture || app.input.typing || Object.values(app.input.keys).includes(e.code)) return;
      if (e.code === 'KeyF') app.full();
      if (e.code === 'KeyM') { app.muted = !app.muted; app.applyOptions(); }
    });
    addEventListener('resize', () => app.touch.place());
    addEventListener('blur', () => app.touch.release());
    addEventListener('hashchange', () => { app.invite = invitedTo(location.hash); if (app.invite && app.ready && !app.screen.online) app.go(new Title(app)); });
    let last = performance.now(), debt = 0;
    const governor = new Governor(app.tube);
    const loop = (now) => {
      requestAnimationFrame(loop);
      app.input.pollPads(navigator.getGamepads?.() ?? []);
      app.session?.pump();
      if (app.prepared) governor.frame(now - last); // not while loading
      debt = Math.min(debt + (now - last) / TICK, 6); last = now;
      if (debt <= 0.9) return; // faster displays repeat the picture
      while (debt > 0.9) { app.tick(performance.now()); debt = Math.max(debt - 1, -0.1); }
      app.draw();
    };
    requestAnimationFrame(loop);
    if (LOOPBACK.has(location.hostname)) window.game = app; // for the browser tests; holds no token
  } catch (e) {
    note.textContent = `Street Champion could not start: ${e.message}`;
  }
}
if (typeof document !== 'undefined') main();
