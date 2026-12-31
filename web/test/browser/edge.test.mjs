// Unkind conditions in a real browser: gamepads, hidden tabs, missing features, slow loading.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { WEB, sleep, startServer } from '../helpers.mjs';

const { chromium } = createRequire('/')('playwright');
let files, page, server, browser;
before(async () => {
  files = spawn('node', [`${WEB}serve.mjs`, '0']);
  page = String(await new Promise((r) => { files.stdout.once('data', r); })).trim();
  server = await startServer({ DUEL_ALLOWED_ORIGINS: page.replace(/\/$/, ''), DUEL_ALLOW_NO_ORIGIN: 'false' });
  browser = await chromium.launch();
});
after(async () => { await browser.close(); files.kill(); await server.stop(); });

async function open(init) {
  const p = await (await browser.newContext({ viewport: { width: 512, height: 384 } })).newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.stack));
  if (init) await p.addInitScript(init);
  p.ready = p.goto(`${page}?server=${server.url}`);
  await p.ready;
  return p;
}
const name = (p) => p.evaluate(() => window.game?.screen.constructor.name);
const on = (p, n, timeout = 30000) => p.waitForFunction((x) => window.game?.screen.constructor.name === x && !window.game.next && window.game.fade < 8, n, { timeout, polling: 30 }).catch(async (e) => { throw new Error(`wanted ${n}, is on ${await name(p)}: ${p.errors} ${e.message.split('\n')[0]}`); });
const press = async (p, k, ms = 50) => { await p.keyboard.down(k); await sleep(ms); await p.keyboard.up(k); await sleep(60); };
const show = (p, screen, ...args) => p.evaluate(async ([s, a]) => { const m = await import('./js/screens.js'); window.game.go(new m[s](window.game, ...a)); }, [screen, args]);

test('a gamepad plays from the title to the fight, and its throw does not open the menu', async () => {
  const p = await open(() => {
    window.pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [window.pad];
  });
  const button = async (i) => { await p.evaluate((n) => { window.pad.buttons[n].pressed = true; }, i); await sleep(60); await p.evaluate((n) => { window.pad.buttons[n].pressed = false; }, i); await sleep(60); };
  await on(p, 'Title'); await button(9); await on(p, 'Menu'); await button(13); await button(13); await button(0); await on(p, 'Select');
  await button(0); await p.waitForFunction(() => window.game.screen.stageOf === 1 && !window.game.screen.lock); await sleep(200); await button(0); await on(p, 'Fight'); await sleep(1500);
  const thrown = () => p.evaluate(() => window.game.screen.match.confirmed.p[0].prevMove === 5 || window.game.screen.match.confirmed.p[0].move === 5);
  await p.evaluate(() => { const s = window.game.screen; s.match.players[1] = () => ({ buttons: 0, move: 0 }); });
  await p.evaluate(() => { window.pad.buttons[4].pressed = true; }); await sleep(90);
  assert.ok(await thrown(), 'the throw comes out');
  await p.evaluate(() => { window.pad.buttons[4].pressed = false; }); await sleep(60);
  assert.equal(await p.evaluate(() => window.game.screen.pause), null, 'throw opened the menu');
  // The same for the keyboard, with a tap shorter than one frame.
  await p.evaluate(() => { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyL' })); }); await sleep(60);
  assert.equal(await p.evaluate(() => window.game.screen.pause), null, 'quick throw opened the menu');
  await button(9); assert.equal(await p.evaluate(() => window.game.screen.pause), 0, 'start pauses');
  assert.deepEqual(p.errors, []);
});

test('a match that begins and ends in a hidden tab is not lost on the player', async () => {
  const p = await open(() => { // frames can be held back, as a hidden tab does
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => { const wait = (t) => (window.frozen ? setTimeout(() => wait(performance.now()), 50) : f(t)); return real(wait); };
  }), q = await open();
  await on(p, 'Title'); await on(q, 'Title');
  await show(p, 'Queue', 0); await on(p, 'Queue'); await sleep(300);
  await p.evaluate(() => { window.frozen = true; Object.defineProperty(document, 'hidden', { get: () => window.frozen }); });
  await show(q, 'Queue', 1); await on(q, 'Fight'); await sleep(500);
  assert.match(await p.evaluate(() => document.title), /FIGHT/, 'the tab calls the player');
  await q.evaluate(() => { window.game.session.leave(); });
  await p.waitForFunction(() => window.game.session.status === 'over', null, { timeout: 60000, polling: 100 });
  await p.evaluate(() => { window.frozen = false; });
  await on(p, 'Result', 5000);
  assert.equal(await p.evaluate(() => window.game.screen.won), true);
});

test('a reload takes the seat back before pictures and sound are ready', async () => {
  const [p, q] = await Promise.all([open(), open()]);
  await on(p, 'Title'); await on(q, 'Title'); await show(p, 'Queue', 0); await show(q, 'Queue', 1); await on(p, 'Fight');
  await p.context().route('**/synth-worker.js', () => { /* never answered: sound that takes forever */ });
  // The page is busy drawing afterwards, so asking it from outside would measure that as well.
  await p.addInitScript(() => { const get = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data').get; Object.defineProperty(MessageEvent.prototype, 'data', { get() { const d = get.call(this); if (d instanceof ArrayBuffer && this.target instanceof WebSocket) window.seated ??= performance.now(); return d; } }); });
  await p.reload();
  await p.waitForFunction(() => window.game?.session?.status === 'playing', null, { timeout: 20000, polling: 30 });
  const seated = await p.evaluate(() => window.seated);
  assert.ok(seated < 2500, `seat taken after ${seated} ms`);
  await on(p, 'Fight', 6000);
});

const PLAY = async (p) => { await on(p, 'Title'); await press(p, 'Enter'); await on(p, 'Menu'); await show(p, 'Versus', [0, 1]); await on(p, 'Fight'); await sleep(800); assert.ok(await p.evaluate(() => window.game.screen.match.confirmed.frame) > 10); assert.deepEqual(p.errors, []); };

test('plays with storage blocked', async () => {
  const p = await open(() => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await PLAY(p);
});
test('plays without WebGL', async () => {
  const p = await open(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function get(k, ...a) { return k === 'webgl' ? null : g.call(this, k, ...a); }; });
  await PLAY(p);
});
test('plays when the shader does not build', async () => {
  const p = await open(() => { const g = WebGLRenderingContext.prototype.getProgramParameter; WebGLRenderingContext.prototype.getProgramParameter = function get(q, k) { return k === this.LINK_STATUS ? false : g.call(this, q, k); }; });
  await PLAY(p);
});
test('plays when the audio device fails', async () => {
  const p = await open(() => { window.AudioContext = class { constructor() { throw new Error('no device'); } }; });
  await PLAY(p);
});
test('survives a lost graphics context', async () => {
  const p = await open(); await PLAY(p);
  const lit = () => p.evaluate(() => { const { tube, video } = window.game, { gl, canvas } = tube, b = new Uint8Array(4 * 400); window.game.draw(); gl.readPixels(100, canvas.height >> 1, 100, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); void video; return b.reduce((s, x) => s + x, 0) - 25500; });
  assert.ok(await lit() > 1000);
  await p.evaluate(async () => { const x = window.game.tube.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise((r) => { setTimeout(r, 300); }); x.restoreContext(); await new Promise((r) => { setTimeout(r, 300); }); });
  assert.ok(await lit() > 1000, 'the picture comes back');
  assert.deepEqual(p.errors, []);
});
