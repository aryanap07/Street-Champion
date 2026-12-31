// Lines break and pages freeze at random. Afterwards everybody must be with their own friends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage, newSim, sleep, startProxy, startServer } from '../helpers.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { createBot } from '../../js/bot.js';

for (const seed of [1, 2]) test(`broken lines and frozen pages, seed ${seed}`, { timeout: 60000 }, async (t) => {
  let z = seed * 7919;
  const random = () => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return z / 4294967296; };
  const server = await startServer({ DUEL_LOG_LEVEL: 'warn' }), all = [], seen = { broken: 0, frozen: 0, ended: 0, compared: 0 };
  const count = (s) => { seen.compared += s.stats.compared; assert.equal(s.stats.mismatches, 0); };
  const join = (p) => {
    const bot = createBot(3);
    p.s = new Session({ sim: p.sim, url: p.proxy.url, room: p.room, name: p.name, store: tokenStore(p.store), sample: () => bot(p.s.confirmed, p.s.slot) });
    p.s.join(random() < 0.5 ? 'ossa_vane' : 'brug_tallow');
  };
  // Rooms of two, three and four.
  for (const [i, room] of [...'BBCCCDDDD'].entries()) {
    const p = { sim: await newSim(), proxy: await startProxy(server.port, { delay: random() * 60, jitter: random() * 30 }), room: room.repeat(4), name: `P${i}`, store: memoryStorage(), awakeAt: 0 };
    join(p); all.push(p);
  }
  const wrong = [], timer = setInterval(() => {
    for (const p of all) {
      if (performance.now() < p.awakeAt) continue;
      const { s } = p;
      s.pump(); s.view();
      if (s.status === 'queued' && s.lobby?.you === 0 && s.lobby.members.length > 1 && !s.lobby.starting && random() < 0.02) s.begin();
      if (s.status !== 'over' && s.status !== 'failed') continue;
      if (s.status === 'failed' && !['gone', 'bad_token'].includes(s.failure)) wrong.push(s.failure); // away for too long is fair
      if (s.result && !s.result.verified) wrong.push('unverified result');
      if (p.store.size()) wrong.push('token left behind');
      count(s); seen.ended++; join(p);
    }
  }, 10);
  const until = performance.now() + 22000;
  while (performance.now() < until) {
    await sleep(150 + random() * 400);
    const p = all[Math.floor(random() * all.length)];
    if (random() < 0.55) { p.proxy.cut(); seen.broken++; } else { p.awakeAt = performance.now() + random() * 7000; seen.frozen++; }
  }
  // In each room some may fight while the others wait, but all must know of each other.
  const apart = () => ['BBBB', 'CCCC', 'DDDD'].filter((room) => {
    const group = all.filter((p) => p.room === room), fight = group.filter((p) => p.s.status === 'playing'), wait = group.filter((p) => p.s.status === 'queued' && p.s.lobby);
    const names = (list) => list.map((p) => p.name).sort().join(), all_ = (list, f) => list.every(f);
    return fight.length + wait.length < group.length ||
      !all_(fight, ({ s, name }) => s.names[s.slot] === name && s.names.length === s.chars.length && all_(s.names, (q) => group.some((p) => p.name === q)) &&
        all_(fight, (q) => q.s.seed !== s.seed || s.names[q.s.slot] === q.name)) || // two who wait may start a duel of their own
      !all_(wait, ({ s, name }) => s.lobby.members[s.lobby.you].name === name && names(s.lobby.members) === names(wait));
  }).map((room) => `${room} ${all.filter((p) => p.room === room).map((p) => p.s.status)}`);
  for (let i = 0; i < 200 && apart().length; i++) await sleep(100);
  const left = apart();
  clearInterval(timer);
  for (const p of all) { count(p.s); p.s.leave(); p.proxy.stop(); }
  const faults = Object.entries(await server.metrics()).filter(([k, n]) => /desync|panic/i.test(k) && n);
  await server.stop();
  t.diagnostic(JSON.stringify(seen));
  assert.deepEqual([left, wrong, faults], [[], [], []]);
  assert.ok(seen.compared > 2000);
});
