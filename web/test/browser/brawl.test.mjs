// Four friends in four browsers: they gather, one is warming up, the host starts, and the last one standing is the champion.
import test, { after, before } from 'node:test';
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
after(async () => { await browser.close(); files.kill(); await server.stop(); });

const on = (p, n, timeout = 30000) => p.waitForFunction((x) => window.game?.screen.constructor.name === x && !window.game.next && window.game.fade === 0, n, { timeout, polling: 30 });
const tap = async (p, key) => { await p.keyboard.press(key, { delay: 40 }); await sleep(60); };
async function join(name, char) {
  const c = await browser.newContext({ viewport: { width: 512, height: 384 } });
  await c.addInitScript((n) => localStorage.setItem('streetchampion.options', JSON.stringify({ taught: true, matches: 3, name: n })), name);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.stack));
  await p.goto(`${page}?server=${server.url}#room=BCDF`);
  await on(p, 'Title'); await tap(p, 'Enter'); await on(p, 'NameEntry'); await tap(p, 'Enter'); await on(p, 'Select');
  for (let k = 0; k < char; k++) await tap(p, 'KeyD');
  await tap(p, 'Enter'); await on(p, 'Lobby');
  return p;
}
const here = (p, n) => p.waitForFunction((k) => window.game.session?.lobby?.members.length === k, n, { timeout: 8000, polling: 30 });

test('four friends brawl', { timeout: 110000 }, async () => {
  const all = [await join('ARYA', 0)];
  assert.equal(await all[0].evaluate(() => window.game.screen.items.some(([n]) => n === 'START')), false, 'nobody to fight yet');
  for (const [name, char] of [['MIRA', 3], ['JO', 4]]) { all.push(await join(name, char)); await here(all[0], all.length); }
  await all[2].screenshot({ path: `${SHOTS}lobby.png` });
  assert.deepEqual(await all[2].evaluate(() => window.game.screen.items.map(([n]) => n)), ['COPY LINK', 'WARM UP', 'LEAVE'], 'only the host has START');
  // One warms up meanwhile and is still counted; the last of four sets the clock going, and the host does not wait for it.
  await tap(all[2], 'KeyD'); await tap(all[2], 'Enter'); await on(all[2], 'Warmup');
  all.push(await join('', 5)); await here(all[0], 4);
  await all[0].waitForFunction(() => { const s = window.game.screen; return s.canStart && s.t - s.ready > 40 && s.items[s.at][0] === 'START'; });
  await tap(all[0], 'Enter');
  await Promise.all(all.map((p) => on(p, 'Fight', 10000)));
  for (const [i, p] of all.entries()) assert.deepEqual(await p.evaluate(() => { const { match, view } = window.game.screen; return [match.slot, match.chars, view.names]; }), [i, [0, 3, 4, 5], ['ARYA', 'MIRA', 'JO', 'Tess']]);
  await sleep(1200); await all[1].screenshot({ path: `${SHOTS}brawl.png` });

  // The computer plays for three; the first stands still, is out before long, and sees it.
  for (const p of all.slice(1)) await p.evaluate(async () => { const { createBot } = await import('./js/bot.js'), s = window.game.session, bot = createBot(3); s.sample = () => (s.status === 'playing' && s.confirmed ? bot(s.confirmed, s.slot) : { buttons: 0, move: 0 }); });
  await all[0].waitForFunction(() => window.game.session.confirmed.p[0].health <= 0, null, { timeout: 60000, polling: 30 });
  await sleep(300); await all[0].screenshot({ path: `${SHOTS}brawl-out.png` });
  await all[0].waitForFunction(() => window.game.session.confirmed.round === 2 && window.game.session.confirmed.p[0].health > 0, null, { timeout: 60000, polling: 30 });
  for (const p of all) assert.ok(await p.evaluate(() => { const { stats } = window.game.session; return stats.compared > 300 && stats.mismatches === 0; }));

  // Three give up one after the other. Nobody has to wait, and the one who stays wins.
  for (const p of [all[3], all[1], all[2]]) { await tap(p, 'Escape'); await tap(p, 'KeyS'); await tap(p, 'Enter'); await on(p, 'Menu'); }
  await on(all[0], 'Result', 30000);
  assert.ok(await all[0].evaluate(() => window.game.screen.won));
  await sleep(1300); await all[0].screenshot({ path: `${SHOTS}champion.png` });
  await tap(all[0], 'Enter'); await on(all[0], 'Lobby');
  for (const p of all) { assert.deepEqual(p.errors, []); await p.context().close(); }
});
