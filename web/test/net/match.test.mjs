// A whole match in real time against the real server binary, over a slow link.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, startProxy } from '../helpers.mjs';
import { player, until, stopAll } from './common.mjs';

let server;
before(async () => { server = await startServer({ DUEL_LOG_LEVEL: 'warn' }); });
after(async () => { stopAll(); await server.stop(); });

test('a full match over 45-60 ms each way stays identical and verified', { timeout: 200000 }, async (t) => {
  const proxy = await startProxy(server.port, { delay: 45, jitter: 15 });
  const a = await player(proxy.url, 'ossa_vane'), b = await player(proxy.url, 'brug_tallow');
  await until('match', () => a.status === 'playing' && b.status === 'playing', 5000);
  assert.ok(a.storage.size() === 1, 'token kept for a reload');
  await until('end', () => a.status === 'over' && b.status === 'over', 190000);
  for (const p of [a, b]) {
    t.diagnostic(JSON.stringify({ frames: p.frame, ...p.stats, avgAhead: +(p.aheadSum / p.views).toFixed(1), maxAhead: p.maxAhead, back: p.back }));
    assert.equal(p.stats.mismatches, 0);
    assert.equal(p.stats.errors, 0);
    assert.ok(p.stats.compared > p.frame * 0.99);
    assert.ok(p.stats.predicted < p.frame * 0.1, `server had to predict ${p.stats.predicted}`);
    assert.equal(p.result.reason, 0);
    assert.ok(p.result.verified);
    assert.equal(p.storage.size(), 0, 'token cleared at the end of the match');
  }
  assert.equal(a.result.result, b.result.result);
  proxy.stop();
});

test('the server saw no desync', async () => {
  const m = await server.metrics();
  const desyncs = Object.entries(m).filter(([k]) => /desync/.test(k)).reduce((n, [, v]) => n + v, 0);
  assert.equal(desyncs, 0);
  assert.ok(Object.entries(m).some(([k, v]) => /verified/.test(k) && v > 1000));
});
