// Situations that are rare for one player and daily for a server.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, sleep, memoryStorage, startProxy, startServer } from '../helpers.mjs';
import { player, stopAll, until } from './common.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { createBot } from '../../js/bot.js';

const servers = [];
const serve = async () => { const s = await startServer(); servers.push(s); return s; };
after(async () => { stopAll(); await Promise.all(servers.map((s) => s.stop())); setTimeout(() => process.exit(), 500).unref(); });
const pair = async (url, url2 = url) => { const a = await player(url, 'ossa_vane'); await until('queued', () => a.status === 'queued', 5000); const b = await player(url2, 'brug_tallow'); await until('start', () => a.status === 'playing' && b.status === 'playing', 5000); return [a, b]; };
const clean = (...ps) => { for (const p of ps) { assert.equal(p.stats.mismatches, 0); assert.equal(p.stats.errors, 0); } };

test('both players lose the line at once and both come back', async () => {
  const s = await serve(), proxy = await startProxy(s.port), [a, b] = await pair(proxy.url);
  await sleep(2500);
  for (let i = 0; i < 3; i++) {
    proxy.cut();
    await until('lost', () => a.status === 'lost' || b.status === 'lost', 3000);
    await until('back', () => a.status === 'playing' && b.status === 'playing', 8000);
    await sleep(1200);
  }
  assert.ok(a.stats.reattached >= 3 && b.stats.reattached >= 3);
  const f = a.frame; await sleep(1500); assert.ok(a.frame > f + 60 && Math.abs(a.frame - b.frame) < 12);
  clean(a, b); proxy.stop();
});

test('the same seat opened twice: the newer window plays, the older one is told', async () => {
  const s = await serve(), [a, b] = await pair(s.url);
  await sleep(1500);
  const copy = memoryStorage(); copy.setItem('streetchampion.session', a.storage.getItem('streetchampion.session'));
  const bot = createBot(1), sim = await newSim(), c = new Session({ sim, url: s.url, store: tokenStore(copy), sample: () => bot(c.confirmed, c.slot) });
  assert.ok(c.resume()); const timer = setInterval(() => { c.pump(); c.view(); }, 8);
  await until('moved', () => c.status === 'playing' && a.status === 'failed', 5000);
  assert.equal(a.failure, 'replaced');
  await sleep(1500); assert.equal(c.status, 'playing', 'the two do not fight over the seat'); clean(b, c);
  clearInterval(timer); c.leave();
});

test('leaving: the other player wins; leaving while cut off leaves nothing behind', async () => {
  const s = await serve(), [a, b] = await pair(s.url);
  await sleep(1500); a.leave();
  await until('result', () => b.status === 'over', 40000);
  assert.equal(b.result.result, b.slot + 1); assert.equal(b.storage.size(), 0); clean(b);
  const proxy = await startProxy(s.port), [c, d] = await pair(proxy.url, s.url);
  await sleep(1000); proxy.stop(); await until('lost', () => c.status === 'lost', 3000);
  c.leave(); assert.equal(c.status, 'over'); assert.equal(c.storage.size(), 0);
  await sleep(1500); assert.equal(c.status, 'over', 'no reconnecting after leaving');
  await until('result', () => d.status === 'over', 40000);
  assert.equal(d.result.result, d.slot + 1);
});

test('a server that restarts ends matches and queues with a reason', async () => {
  const s = await serve(), [a, b] = await pair(s.url), q = await player(s.url, 'ossa_vane');
  await until('queued', () => q.status === 'queued', 5000); await sleep(800);
  await s.stop(); servers.splice(servers.indexOf(s), 1);
  await until('all told', () => [a, b, q].every((p) => p.status === 'failed' || p.status === 'over'), 6000);
  for (const p of [a, b]) assert.ok(p.failure === 'shutting_down' || p.result?.reason === 1, `${p.status} ${p.failure}`);
  assert.equal(q.failure, 'shutting_down');
  for (const p of [a, b, q]) assert.equal(p.storage.size(), 0);
});

test('computer clocks that run 0.3 % fast and slow stay in step', async () => {
  const s = await serve(), sim = [await newSim(), await newSim()], ps = [1.003, 0.997].map((k, i) => {
    const bot = createBot(2), p = new Session({ sim: sim[i], url: s.url, store: tokenStore(memoryStorage()), sample: () => bot(p.confirmed, p.slot), now: () => performance.now() * k });
    p.join(i ? 'brug_tallow' : 'ossa_vane'); p.timer = setInterval(() => { p.pump(); p.view(); }, 8); return p;
  });
  await until('start', () => ps.every((p) => p.status === 'playing'), 5000); await sleep(2000);
  const before = ps.map((p) => p.stats.predicted); await sleep(25000);
  ps.forEach((p, i) => { assert.ok(p.stats.predicted - before[i] < 60, `late inputs: ${p.stats.predicted - before[i]} in 25 s`); clearInterval(p.timer); p.leave(); });
  clean(...ps);
});
