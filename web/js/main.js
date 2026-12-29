// Start-up and the main loop.
import { Video } from './gfx.js';
import { Governor, Tube } from './crt.js';
import { Audio } from './audio.js';
import { ACTIONS, Input, PRESETS } from './input.js';
import { Session, tokenStore } from './session.js';
import { loadSim } from './sim.js';
import { C, loadPalettes, say } from './ui.js';
import { Boot, Fight, Message, Title, afterMatch } from './screens.js';
import { SERVER } from '../config.js';

const OPTIONS_KEY = 'streetchampion.options';
const TICK = 1000 / 60;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// serverURL picks the game server: config.js, else the page's own host. On this machine the
// server usually runs beside a file server, so port 8080 is tried, and ?server= may override it.
// Elsewhere ?server= is ignored, so a link cannot send players to a stranger's server.
export function serverURL(location, configured) {
  const local = LOOPBACK.has(location.hostname), wanted = new URLSearchParams(location.search).get('server');
  if (local && wanted) {
    const u = new URL(wanted);
    if (u.protocol === 'ws:' && LOOPBACK.has(u.hostname)) return u.href;
  }
  if (configured) return configured;
  if (local && location.port !== '8080') return `ws://${location.hostname}:8080/ws`;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function loadOptions() {
  const o = { look: 0, music: 7, sound: 8, level: 1, preset: 'A', keys: { ...PRESETS.A }, flash: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const s = JSON.parse(localStorage.getItem(OPTIONS_KEY));
    for (const [k, hi] of [['look', 2], ['music', 10], ['sound', 10], ['level', 3]]) if (Number.isInteger(s[k]) && s[k] >= 0 && s[k] <= hi) o[k] = s[k];
    if (typeof s.flash === 'boolean') o.flash = s.flash;
    if (ACTIONS.every((a) => typeof s.keys?.[a] === 'string')) { o.keys = Object.fromEntries(ACTIONS.map((a) => [a, s.keys[a]])); o.preset = ['A', 'B'].includes(s.preset) ? s.preset : 'CUSTOM'; }
  } catch { /* nothing saved yet, or unreadable: the defaults stand */ }
  return o;
}

class App {
  constructor(canvas, sim, data) {
    Object.assign(this, { sim, data });
    this.video = new Video();
    this.tube = new Tube(canvas);
    this.audio = new Audio();
    this.options = loadOptions();
    this.input = new Input(this.options.keys);
    this.input.attach(window);
    this.input.anyKey = () => this.audio.unlock();
    let storage = null;
    try { storage = sessionStorage; } catch { /* blocked: a reload cannot return to a match */ }
    this.store = tokenStore(storage);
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

  newSession() {
    this.session?.leave();
    this.session = new Session({ sim: this.sim, url: this.url, store: this.store, sample: () => (this.screen?.pause == null ? this.input.sample() : { buttons: 0, move: 0 }) });
    return this.session;
  }
  connect(char) { const s = this.newSession(); s.join(this.data.characters[char].id); return s; }

  booted() {
    if (this.ready) return;
    this.ready = true;
    this.go(this.session ? new Resume(this, this.session) : new Title(this), Boolean(this.session));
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
    screen.enter?.(v);
  }

  tick(now) {
    this.ticks++;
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
  const canvas = document.getElementById('screen'), note = document.getElementById('note');
  const get = async (path, how) => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r[how](); };
  try {
    const [wasm, rules, ...characters] = await Promise.all([get('sim.wasm', 'arrayBuffer'), ...['rules', 'ossa_vane', 'brug_tallow'].map((n) => get(`data/${n}.json`, 'json'))]);
    const app = new App(canvas, await loadSim(wasm), { rules, characters });
    note.remove();
    // The worker's beat also calls a player back whose rival arrives while the tab is hidden.
    let called = null;
    const pulse = () => {
      const { session } = app;
      session?.pump();
      if (document.hidden && session?.status === 'playing' && called !== session) { called = session; document.title = 'FIGHT! - Street Champion'; app.audio.effect('bell'); }
    };
    document.addEventListener('visibilitychange', () => { document.title = 'Street Champion'; });
    try { new Worker(new URL('./pulse-worker.js', import.meta.url)).onmessage = pulse; } catch { setInterval(pulse, 25); }
    addEventListener('keydown', (e) => { // shortcuts, unless the player fights with these keys
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || app.input.capture || Object.values(app.input.keys).includes(e.code)) return;
      if (e.code === 'KeyF') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => { /* refused: stays a window */ }); }
      if (e.code === 'KeyM') { app.muted = !app.muted; app.applyOptions(); }
    });
    addEventListener('resize', () => app.tube.resize());
    app.tube.resize();
    let last = performance.now(), debt = 0;
    const governor = new Governor(app.tube);
    const loop = (now) => {
      requestAnimationFrame(loop);
      app.input.pollPads(navigator.getGamepads?.() ?? []);
      app.session?.pump();
      if (app.ready) governor.frame(now - last); // not while loading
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
