// Meeting a friend by link on two phones, playing by touch, and warming up while waiting.
import test, { after, afterEach, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { WEB, sleep, startServer } from '../helpers.mjs';

const { chromium } = createRequire('/')('playwright');
const SHOTS = `${WEB}test/shots/`;
let files, page, server, browser;
before(async () => {
  mkdirSync(SHOTS, { recursive: true });
  files = spawn('node', [`${WEB}serve.mjs`, '0']);
  page = String(await new Promise((r) => { files.stdout.once('data', r); })).trim();
  server = await startServer({ DUEL_ALLOWED_ORIGINS: page.replace(/\/$/, ''), DUEL_ALLOW_NO_ORIGIN: 'false' });
  browser = await chromium.launch();
});
afterEach(async () => { for (const c of browser.contexts()) await c.close(); }); // one failure must not disturb the next test
after(async () => { await browser.close(); files.kill(); await server.stop(); });

const on = (p, n, timeout = 30000) => p.waitForFunction((x) => window.game?.screen.constructor.name === x && !window.game.next && window.game.fade === 0, n, { timeout, polling: 30 });
async function open({ phone, hash = '', options = { taught: true } }) {
  const size = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } }[phone];
  const c = await browser.newContext(size ? { viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 640, height: 480 } });
  await c.addInitScript((o) => { if (!localStorage.length) localStorage.setItem('streetchampion.options', JSON.stringify(o)); Object.defineProperty(navigator, 'share', { value: async (what) => { window.shared = what; } }); }, options);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.stack));
  await p.goto(`${page}?server=${server.url}${hash}`);
  const cdp = await c.newCDPSession(p);
  p.fingers = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  // at: a point of the picture; button: the middle of a control
  p.at = (x, y) => p.evaluate(([a, b]) => { const s = window.game.touch.at.screen; return [s.x + (a / 384) * s.w, s.y + (b / 224) * s.h]; }, [x, y]);
  p.button = (id) => p.evaluate((n) => { const { stick, buttons } = window.game.touch.at, b = n === 'stick' ? stick : buttons.find((q) => q.id === n); return [b.x, b.y, b.r]; }, id);
  p.touch = async (x, y) => { const q = await p.at(x, y); if (phone) await p.touchscreen.tap(...q); else await p.mouse.click(...q); await sleep(120); };
  await on(p, 'Title');
  return p;
}
const mine = (p) => p.evaluate(() => { const m = window.game.screen.match, q = m.confirmed.p[m.slot]; return { x: q.x, y: q.y, action: q.action, move: q.move }; });

// until waits for what the server says about this player's fighter; on a busy computer that takes longer.
const until = async (p, what, f) => { for (const t = Date.now(); !f(await mine(p)); await sleep(15)) assert.ok(Date.now() - t < 5000, what); };

test('two friends meet by link on their phones and fight by touch', { timeout: 90000 }, async () => {
  const a = await open({ phone: 'portrait' });
  await sleep(900); await a.screenshot({ path: `${SHOTS}phone-title.png` });
  await a.touch(192, 150); await on(a, 'Menu'); await a.touch(192, 98); await on(a, 'Friend'); await a.touch(192, 71); await on(a, 'NameEntry');
  for (const [x, y] of [[72, 94], [332 - 60 - 0, 94], [72, 94]]) await a.touch(x, y); // A, K, A
  assert.equal(await a.evaluate(() => window.game.screen.name), 'AKA');
  await a.screenshot({ path: `${SHOTS}phone-name.png` });
  await a.touch(270, 150); await on(a, 'Select'); await a.touch(74, 100); await on(a, 'Lobby'); await sleep(300);
  await a.touch(100, 198);
  const { url } = await a.evaluate(() => window.shared), room = /#room=([B-Z3479]{4})$/.exec(url)?.[1];
  assert.ok(room, url);
  await a.screenshot({ path: `${SHOTS}phone-room.png` });

  await a.reload(); await on(a, 'Lobby'); // a phone may drop the page while its owner is in another app
  assert.equal(await a.evaluate(() => `${window.game.room} ${window.game.session.room} ${window.game.screen.char}`), `${room} ${room} 0`);

  // A stranger who searches at the same time must not get in between.
  const s = await open({}); await s.evaluate(async () => { const m = await import('./js/screens.js'); window.game.go(new m.Queue(window.game, 0)); }); await on(s, 'Queue');
  const b = await open({ phone: 'landscape', hash: `#room=${room}` });
  await b.touch(192, 150); await on(b, 'NameEntry');
  assert.equal(await b.evaluate(() => location.hash), '', 'an invitation is used once');
  await b.touch(270, 150); await on(b, 'Select'); await b.touch(290, 44); await b.touch(290, 44); await on(b, 'Lobby');
  // Tapped in the very moment in which START takes the place of another button.
  await a.waitForFunction(() => { const s = window.game.screen; if (!s.canStart) return false; s.tap(54, 198); return true; }, null, { polling: 'raf' }); await sleep(200);
  assert.equal(await a.evaluate(() => window.game.session.status), 'queued', 'START does not take a tap that was meant for another button');
  assert.deepEqual(await b.evaluate(() => { const { you, members } = window.game.session.lobby; return [you, members.map((m) => m.name)]; }), [1, ['AKA', '']]);
  await b.screenshot({ path: `${SHOTS}phone-lobby.png` });
  await a.waitForFunction(() => { const s = window.game.screen; return s.ready !== null && s.t - s.ready > 30; }); await a.touch(54, 198);
  await Promise.all([on(a, 'Fight'), on(b, 'Fight')]); await sleep(2600);
  assert.equal(await s.evaluate(() => window.game.screen.constructor.name), 'Queue');
  assert.deepEqual(await b.evaluate(() => window.game.screen.view.names), ['AKA', 'Magnus Hale']);

  // Two thumbs at once: walk with one, strike with the other.
  const [sx, sy, r] = await b.button('stick'), [hx, hy] = await b.button('hp'), from = await mine(b);
  await b.fingers('touchStart', [[sx - r * 0.7, sy]]); 
  await until(b, 'the stick walks', (q) => q.x !== from.x);
  await b.fingers('touchStart', [[sx - r * 0.7, sy], [hx, hy]]); // seen when the server's answer is in, later on a busy computer
  await until(b, 'the other thumb strikes', (q) => q.move === 2);
  await b.screenshot({ path: `${SHOTS}phone-fight.png` });
  await b.fingers('touchEnd', []); await sleep(700);
  await b.fingers('touchStart', [[sx, sy - r * 0.8]]); await until(b, 'up jumps', (q) => q.y > 0); await b.fingers('touchEnd', []); await until(b, 'lands', (q) => q.y === 0 && q.action <= 2);
  const [bx, by] = await b.button('block'); await b.fingers('touchStart', [[bx, by]]); await until(b, 'block is held', (q) => q.action === 3); await b.fingers('touchEnd', []); await until(b, 'and let go', (q) => q.action !== 3);
  await a.screenshot({ path: `${SHOTS}phone-fight-upright.png` });

  // Giving up by touch; the other one is offered a rematch with the same friend.
  const [mx, my] = await b.button('menu'); await b.touchscreen.tap(mx, my); await sleep(150);
  assert.equal(await b.evaluate(() => window.game.screen.pause), 0);
  await b.touch(192, 125); await on(b, 'Menu');
  await b.evaluate(() => { window.game.enterRoom(''); });
  await on(a, 'Result', 60000); await sleep(1300); await a.screenshot({ path: `${SHOTS}phone-result.png` });
  await a.touch(192, 204); await on(a, 'Lobby'); assert.equal(await a.evaluate(() => window.game.session.room), room);
  for (const p of [a, b, s]) { assert.deepEqual(p.errors, []); await p.context().close(); }
});

test('warming up while waiting: the rival cuts in, and the first lessons are on', { timeout: 60000 }, async () => {
  const a = await open({ options: {} });
  await a.touch(192, 150); await on(a, 'Menu'); await a.touch(192, 71); await on(a, 'NameEntry'); await a.keyboard.press('Enter', { delay: 40 }); await on(a, 'Select'); await a.keyboard.press('Enter', { delay: 40 });
  await on(a, 'Queue'); await a.keyboard.press('Enter', { delay: 40 }); await on(a, 'Warmup'); await sleep(1800);
  await a.screenshot({ path: `${SHOTS}warmup.png` });
  assert.equal(await a.evaluate(() => window.game.screen.coach.asks), 'right');
  await a.keyboard.down('KeyD'); await sleep(200); await a.keyboard.up('KeyD'); await sleep(900);
  assert.equal(await a.evaluate(() => window.game.screen.coach.asks), 'lp');
  assert.equal(await a.evaluate(() => window.game.session.status), 'queued');
  // Paused, back to the waiting room, and in again: still the same search.
  await a.keyboard.press('Escape', { delay: 40 }); await sleep(80); await a.touch(192, 125); await on(a, 'Queue');
  assert.equal(await a.evaluate(() => window.game.session.status), 'queued');
  await a.keyboard.press('Enter', { delay: 40 }); await on(a, 'Warmup');
  const b = await open({}); await b.evaluate(async () => { const m = await import('./js/screens.js'); window.game.go(new m.Queue(window.game, 1)); });
  await Promise.all([on(a, 'Fight', 8000), on(b, 'Fight', 8000)]); await sleep(1900);
  await a.screenshot({ path: `${SHOTS}first-online.png` });
  assert.ok(await a.evaluate(() => window.game.session.confirmed.frame > 60 && window.game.session.stats.mismatches === 0));
  for (const p of [a, b]) { assert.deepEqual(p.errors, []); await p.context().close(); }
});

test('a wrong code is not accepted half-typed, and a typed one leads to the friend', { timeout: 60000 }, async () => {
  const p = await open({});
  await p.touch(192, 150); await on(p, 'Menu'); await p.touch(192, 98); await on(p, 'Friend'); await p.touch(192, 98); await on(p, 'CodeEntry');
  await p.keyboard.type('bca', { delay: 40 }); await p.keyboard.press('Enter', { delay: 40 }); await sleep(300);
  assert.equal(await p.evaluate(() => `${window.game.screen.constructor.name} ${window.game.screen.name}`), 'CodeEntry BC');
  await p.keyboard.type('d9', { delay: 40 }); await p.screenshot({ path: `${SHOTS}code.png` }); await p.keyboard.press('Enter', { delay: 40 }); await on(p, 'NameEntry');
  assert.equal(await p.evaluate(() => window.game.room), 'BCD9');
  assert.deepEqual(p.errors, []); await p.context().close();
});
