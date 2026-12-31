// Two real browsers play a full match through the real server. Needs Playwright and Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { WEB, sleep, startServer } from '../helpers.mjs';

const { chromium } = createRequire('/')('playwright');
const SHOTS = `${WEB}test/shots/`;
mkdirSync(SHOTS, { recursive: true });

test('two browsers play a match', { timeout: 400000 }, async (t) => {
  const files = spawn('node', [`${WEB}serve.mjs`, '0']);
  const page = String(await new Promise((r) => { files.stdout.once('data', r); })).trim(), origin = page.replace(/\/$/, '');
  const server = await startServer({ DUEL_ALLOWED_ORIGINS: origin, DUEL_ALLOW_NO_ORIGIN: 'false' });
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); files.kill(); await server.stop(); });

  const said = [], foreign = [], tokens = new Set();
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 768, height: 576 }, deviceScaleFactor: 1 }), p = await context.newPage();
    p.on('console', (m) => { if (!/GPU stall/.test(m.text())) said.push(m.text()); });
    p.on('pageerror', (e) => said.push(e.stack));
    p.on('request', (r) => { if (!r.url().startsWith(page)) foreign.push(r.url()); });
    p.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => { const k = typeof payload === 'string' && /"token":"([^"]+)"/.exec(payload); if (k) tokens.add(k[1]); }));
    await p.goto(`${page}?server=${server.url}`);
    return p;
  };
  const on = (p, name, timeout = 30000) => p.waitForFunction((n) => window.game?.screen.constructor.name === n && !window.game.next && window.game.fade < 8, name, { timeout, polling: 50 });
  const press = async (p, k) => { await p.keyboard.down(k); await sleep(50); await p.keyboard.up(k); await sleep(50); };
  const frame = (p) => p.evaluate(() => window.game.session?.confirmed?.frame ?? -1);
  const stored = (p) => p.evaluate(() => sessionStorage.length);
  const join = async (p, brug) => {
    await on(p, 'Title'); await press(p, 'Enter'); await on(p, 'Menu'); await press(p, 'Enter'); await on(p, 'NameEntry');
    if (brug) await p.keyboard.type('Mia fm', { delay: 40 }); // f and m are shortcuts elsewhere
    await press(p, 'Enter'); await on(p, 'Select');
    if (brug) await press(p, 'KeyD');
    await press(p, 'Enter');
  };
  const [a, b] = await Promise.all([open(), open()]);
  await join(a, false); await on(a, 'Queue'); await sleep(900);
  await a.screenshot({ path: `${SHOTS}queue.png` });
  await join(b, true);
  await Promise.all([on(a, 'Fight'), on(b, 'Fight')]);
  await sleep(250); await a.screenshot({ path: `${SHOTS}versus-online.png` });
  for (const p of [a, b]) assert.deepEqual(await p.evaluate(() => [window.game.screen.view.names, window.game.muted ?? false, document.fullscreenElement]), [['Vera Cross', 'MIA FM'], false, null]);
  assert.equal(await stored(a), 1, 'token kept for a reload');

  // A is played by the computer through the same path as a player's inputs; B by real key presses.
  const drive = (p) => p.evaluate(async () => { const { createBot } = await import('./js/bot.js'); const g = window.game, bot = createBot(2); g.input.sample = () => bot(g.session.confirmed, g.session.slot); });
  await drive(a);
  await sleep(2000);
  const before = await b.evaluate(() => window.game.session.confirmed.p[window.game.session.slot].x);
  await b.keyboard.down('KeyD'); await b.keyboard.down('KeyA'); await sleep(40); await b.keyboard.up('KeyA');
  await sleep(500); await b.keyboard.up('KeyD');
  assert.notEqual(await b.evaluate(() => window.game.session.confirmed.p[window.game.session.slot].x), before, 'keys move the fighter');
  for (const k of ['KeyU', 'KeyI', 'KeyJ', 'KeyK', 'KeyW', 'KeyL']) { await press(b, k); await sleep(250); }
  await b.screenshot({ path: `${SHOTS}fight-online.png` });
  const pace = await a.evaluate(() => new Promise((r) => { const g = window.game, n = g.ticks, t0 = performance.now(); setTimeout(() => r(((g.ticks - n) * 1000) / (performance.now() - t0)), 2000); }));
  assert.ok(pace > 55 && pace < 65, `60 ticks a second: ${pace}`);

  // A hidden tab gets no animation frames; the pulse worker must keep the match alive.
  await b.evaluate(() => { window.requestAnimationFrame = () => 0; });
  const f0 = await frame(b); await sleep(3000); const f1 = await frame(b);
  assert.ok(f1 - f0 > 150, `match goes on without animation frames: ${f1 - f0}`);

  await b.reload(); // and a reload takes the seat again
  await on(b, 'Fight', 20000); await drive(b);
  assert.ok(await frame(b) >= f1, 'same match after the reload');
  await b.screenshot({ path: `${SHOTS}after-reload.png` });

  for (const p of [a, b]) assert.ok(await p.evaluate((ts) => !ts.some((x) => document.documentElement.outerHTML.includes(x) || location.href.includes(x) || JSON.stringify(localStorage).includes(x)), [...tokens]), 'token nowhere in the page');
  const stats = [a, b].map((p) => p.evaluate(() => new Promise((r) => { const g = window.game, s = g.session, i = setInterval(() => { if (s.status === 'over' || s.status === 'failed') { clearInterval(i); r({ status: s.status, failure: s.failure, result: s.result, ...s.stats }); } }, 50); })));
  const [sa, sb] = await Promise.all(stats);
  t.diagnostic(JSON.stringify({ a: sa, b: sb, pace }));
  assert.equal(sa.status, 'over'); assert.equal(sb.status, 'over');
  assert.deepEqual(sa.result, sb.result);
  assert.equal(sa.mismatches + sb.mismatches, 0, 'both simulated the same match as the server');
  await Promise.all([on(a, 'Result'), on(b, 'Result')]); await sleep(3500);
  await a.screenshot({ path: `${SHOTS}result-a.png` }); await b.screenshot({ path: `${SHOTS}result-b.png` });
  assert.ok(sa.predicted < sa.compared * 0.02, `inputs arrive in time: ${sa.predicted} late of ${sa.compared}`);
  assert.equal(await stored(a) + await stored(b), 0, 'tokens cleared at the end');
  await Promise.all([press(a, 'Enter'), press(b, 'Enter')]); // the next match, in the same pages
  await Promise.all([on(a, 'Fight'), on(b, 'Fight')]); await sleep(2500);
  assert.ok(await frame(a) > 60 && await frame(b) > 60, 'a second match runs');
  await press(a, 'Escape'); await press(a, 'KeyS'); await press(a, 'Enter'); await on(a, 'Menu');
  assert.equal(await stored(a), 0, 'giving up clears the token');
  const m = await server.metrics();
  for (const [k, n] of Object.entries(m)) if (/desync/.test(k)) assert.equal(n, 0, k);
  assert.deepEqual(foreign, []);
  assert.deepEqual(said, []);
  assert.ok(tokens.size >= 2);
  for (const x of tokens) assert.ok(!server.log().includes(x));
});

test('practice: pause stops the match, and it plays to the result', { timeout: 120000 }, async (t) => {
  const files = spawn('node', [`${WEB}serve.mjs`, '0']), page = String(await new Promise((r) => { files.stdout.once('data', r); })).trim();
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); files.kill(); });
  const p = await browser.newPage({ viewport: { width: 768, height: 576 } }), said = [];
  p.on('console', (m) => { if (!/GPU stall/.test(m.text())) said.push(m.text()); }); p.on('pageerror', (e) => said.push(e.stack));
  await p.addInitScript(() => localStorage.setItem('streetchampion.options', '{"taught":true}')); // the computer fights at once
  await p.goto(page);
  const on = (n) => p.waitForFunction((x) => window.game?.screen.constructor.name === x && !window.game.next && window.game.fade < 8, n, { timeout: 80000, polling: 50 });
  const press = async (k) => { await p.keyboard.down(k); await sleep(50); await p.keyboard.up(k); await sleep(50); };
  await on('Title'); t.diagnostic(`title after ${Math.round(await p.evaluate(() => performance.now()))} ms`);
  await press('Enter'); await on('Menu'); await press('KeyS'); await press('KeyS'); await press('Enter'); await on('Select');
  await press('Enter'); await p.waitForFunction(() => window.game.screen.stageOf === 1 && !window.game.screen.lock); await sleep(200); await press('Enter'); await on('Fight'); await sleep(1500);
  const frame = () => p.evaluate(() => window.game.screen.match.confirmed.frame);
  await press('Enter'); await sleep(100); const f = await frame(); await sleep(400); assert.equal(await frame(), f, 'paused');
  await press('KeyS'); await press('Enter'); await press('Escape'); await sleep(400);
  assert.ok(await frame() > f, 'goes on'); assert.ok(await p.evaluate(() => window.game.screen.view.boxes));
  await on('Result'); // nobody plays 1P, so the computer wins
  assert.equal(await p.evaluate(() => window.game.screen.won), false);
  assert.deepEqual(said, []);
});
