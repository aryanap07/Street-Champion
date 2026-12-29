// Lost connections, reloads and refusals against the real server binary.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { newSim, startServer, startProxy, memoryStorage } from '../helpers.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { player, until, stopAll } from './common.mjs';

let server;
before(async () => { server = await startServer({ DUEL_LOG_LEVEL: 'warn' }); });
after(async () => { stopAll(); await server.stop(); });

test('a cut connection is resumed, and a reload resumes with the stored token', { timeout: 60000 }, async () => {
  const proxy = await startProxy(server.port);
  const a = await player(proxy.url, 'ossa_vane', 0), b = await player(server.url, 'ossa_vane', 0);
  await until('match', () => a.status === 'playing' && b.status === 'playing' && a.frame > 60, 5000);
  proxy.cut();
  await until('lost', () => a.status === 'lost', 2000);
  await until('peer notice', () => b.peerLeftAt !== null, 2000);
  await until('back', () => a.status === 'playing', 5000);
  await until('peer back', () => b.peerLeftAt === null, 2000);
  const at = a.frame;
  await until('progress', () => a.frame > at + 60, 3000);
  assert.equal(a.stats.mismatches, 0);

  // A reload: the page is gone without a goodbye, only sessionStorage survives.
  clearInterval(a.timer); proxy.cut();
  const sim = await newSim();
  const c = new Session({ sim, url: proxy.url, store: tokenStore(a.storage), sample: () => ({ buttons: 0, move: 0 }) });
  assert.ok(c.resume());
  const timer = setInterval(() => c.pump(), 8);
  await until('resumed', () => c.status === 'playing' && c.frame > at + 90, 5000);
  assert.equal(c.slot, a.slot);
  assert.equal(c.stats.mismatches, 0);
  clearInterval(timer); c.leave();
  assert.equal(a.storage.size(), 0);
  proxy.stop();
});

test('refusals are reported and leave no token', async () => {
  const a = await player(server.url, 'nobody');
  await until('refused', () => a.status === 'failed', 3000);
  assert.equal(a.failure, 'unknown_character');
  const st = memoryStorage(), store = tokenStore(st);
  store.save(server.url, 'A'.repeat(43));
  const sim = await newSim();
  const c = new Session({ sim, url: server.url, store, sample: () => ({ buttons: 0, move: 0 }) });
  c.resume();
  await until('bad token', () => c.status === 'failed', 3000);
  assert.equal(c.failure, 'bad_token');
  assert.equal(st.size(), 0);
  store.save('ws://elsewhere/ws', 'x');
  assert.equal(store.load(server.url), null, 'a token goes only to the server that issued it');
  const d = await player('ws://127.0.0.1:9/ws', 'ossa_vane');
  await until('unreachable', () => d.status === 'failed', 3000);
  assert.equal(d.failure, 'unreachable');
});
