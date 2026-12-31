// Lost connections, reloads and refusals against the real server binary.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { newSim, startServer, startProxy, memoryStorage, sleep } from '../helpers.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { begin, player, until, stopAll } from './common.mjs';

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

test('nobody waits for an opponent who has given up', { timeout: 30000 }, async () => {
  const a = await player(server.url, 'ossa_vane', 0), b = await player(server.url, 'brug_tallow', 0);
  await until('match', () => a.status === 'playing' && b.status === 'playing' && b.frame > 90, 5000);
  const { slot } = b, left = Date.now();
  a.leave();
  await until('the result', () => b.result, 7000);
  assert.equal(b.result.result, 1 << slot);
  assert.ok(b.result.verified);
  assert.ok(Date.now() - left < 6000, 'two rounds have to be closed, nothing else');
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

test('searching again never finds your own earlier search', { timeout: 30000 }, async (t) => {
  // Like some hosts: the server hears late that a player has closed the connection.
  const late = net.createServer({ allowHalfOpen: true }, (c) => {
    const up = net.connect(server.port, '127.0.0.1');
    let left = false;
    for (const s of [c, up]) s.on('error', () => { /* the other side is gone */ });
    c.on('data', (b) => { if (b[0] === 0x88) { left = true; c.end(); } if (!left) up.write(b); });
    up.on('data', (b) => { if (!left) c.write(b); });
    up.on('close', () => c.destroy());
    c.on('close', () => { if (!left) up.destroy(); });
  });
  await new Promise((r) => { late.listen(0, '127.0.0.1', r); });
  t.after(() => late.close());
  const url = `ws://127.0.0.1:${late.address().port}/ws`;
  for (const who of ['ossa_vane', 'brug_tallow', 'ossa_vane']) {
    const gone = await player(url, who);
    await until('queued', () => gone.status === 'queued', 3000);
    await sleep(700);
    assert.equal(gone.status, 'queued', 'a match without a rival');
    gone.leave();
  }
  const me = await player(url, 'brug_tallow');
  await sleep(3000);
  assert.equal(me.status, 'queued', 'a match without a rival');
  const rival = await player(server.url, 'ossa_vane');
  await until('a real match', () => me.status === 'playing' && rival.status === 'playing' && me.frame > 60, 5000);
  assert.deepEqual([me.peerLeftAt, rival.peerLeftAt], [null, null]);
});

test('a line that breaks before the welcome is tried again, but not for ever', { timeout: 20000 }, async () => {
  let taken = 0; const { port } = server;
  const flaky = net.createServer((a) => { // passes the connection on, but breaks the first few when the hello comes
    const b = net.connect(port, '127.0.0.1'), n = ++taken;
    a.on('error', () => b.destroy()); b.on('error', () => a.destroy()); a.on('close', () => b.destroy()); b.on('close', () => a.destroy());
    let upgraded = false;
    b.on('data', (d) => { a.write(d); if (n <= breaks) setTimeout(() => a.destroy(), 5); });
    a.on('data', (d) => { if (upgraded && n <= breaks) a.destroy(); else b.write(d); upgraded = true; });
  });
  let breaks = 2;
  await new Promise((r) => { flaky.listen(0, '127.0.0.1', r); });
  const url = `ws://127.0.0.1:${flaky.address().port}/ws`, a = await player(url, 'ossa_vane');
  await until('queued', () => a.status === 'queued', 6000);
  assert.equal(taken, 3); a.leave();
  taken = 0; breaks = 99;
  const b = await player(url, 'ossa_vane');
  await until('given up', () => b.status === 'failed', 12000);
  assert.deepEqual([b.failure, taken], ['unreachable', 4]);
  flaky.close();
});

// Sending the link from another app freezes a phone's page and often costs its connection.
test('a search is taken up again after a frozen page, a silent line and a match that began meanwhile', { timeout: 40000 }, async () => {
  const make = async (url, room) => {
    const s = new Session({ sim: await newSim(), url, room, store: tokenStore(memoryStorage()), sample: () => ({ buttons: 0, move: 0 }) });
    s.join('ossa_vane'); s.on = true; s.timer = setInterval(() => { if (s.on) s.pump(); }, 8);
    return s;
  };
  const end = (...all) => { for (const s of all) { clearInterval(s.timer); s.leave(); } };
  const proxy = await startProxy(server.port);

  const host = await make(proxy.url, 'BCDF');
  await until('queued', () => host.status === 'queued', 3000);
  host.on = false; proxy.cut(); await sleep(2000);
  const early = await make(server.url, 'BCDF'); await sleep(1000); // the friend is there first
  assert.equal(early.status, 'queued', 'nobody is matched with a page that sleeps');
  host.on = true;
  await begin([host, early]);
  await until('match', () => host.status === 'playing' && early.status === 'playing', 5000);
  end(host, early);

  // The match begins in the instant in which the line breaks: the same seat must be taken.
  const slow = await startProxy(server.port, { delay: 250 }); // the news of the match is still on its way
  const b = await make(slow.url, 'GHJK');
  await until('queued', () => b.status === 'queued', 3000);
  const c = await make(server.url, 'GHJK');
  await begin([b, c]);
  await until('one plays', () => c.status === 'playing', 5000);
  assert.equal(b.status, 'queued'); slow.cut();
  await until('both play', () => b.status === 'playing' && c.peerLeftAt === null, 6000);
  assert.deepEqual([b.slot, c.slot], [0, 1]); assert.equal(b.seed, c.seed);
  end(b, c); slow.stop();

  // A server that is gone for good is given up in the end.
  const d = await make(proxy.url, 'LMNP');
  await until('queued', () => d.status === 'queued', 3000);
  d.tries = 29; proxy.stop();
  await until('given up', () => d.status === 'failed', 8000);
  assert.equal(d.failure, 'unreachable');
  end(d);
});
