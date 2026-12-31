// Three and four friends in one room, each on a line of their own.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { sleep, startProxy, startServer } from '../helpers.mjs';
import { begin, player, stopAll, until } from './common.mjs';

const CHARS = ['ossa_vane', 'brug_tallow'];
let server;
before(async () => { server = await startServer({ DUEL_LOG_LEVEL: 'warn' }); });
after(async () => { stopAll(); await server.stop(); });

const fair = (p) => { assert.equal(p.stats.mismatches, 0); assert.equal(p.stats.errors, 0); assert.ok(p.stats.compared > 100); };

for (const n of [3, 4]) test(`${n} fight a whole match over lines of different speed`, { timeout: 300000, concurrency: false }, async (t) => {
  const room = 'BCDF'[n - 3].repeat(4), lines = [], all = [];
  t.after(() => { stopAll(); lines.forEach((l) => l.stop()); });
  for (let i = 0; i < n; i++) {
    lines.push(await startProxy(server.port, { delay: 10 + 25 * i, jitter: 10 }));
    all.push(await player(lines[i].url, CHARS[i % 2], 3, room, `P${i}`));
    await until('in the room', () => all[i].lobby, 5000);
  }
  await begin(all);
  await until('match', () => all.every((p) => p.status === 'playing'), 5000);
  assert.deepEqual(all.map((p) => p.slot), [...all.keys()]);
  for (const p of all) assert.deepEqual(p.names, all.map((_, i) => `P${i}`));
  // One line breaks for a moment: the others fight on, and hear that a player is away and back.
  await until('some fight', () => all.every((p) => p.frame > 200), 15000);
  lines[1].cut();
  await until('noticed', () => typeof all[0].away[1] === 'number', 3000);
  assert.equal(all[0].peerLeftAt, null, 'a brawl waits for nobody');
  await until('back', () => all[0].away[1] === null && all[1].stats.reattached === 1, 8000);
  await until('end', () => all.every((p) => p.status === 'over'), 280000);
  for (const p of all) t.diagnostic(JSON.stringify({ frames: p.frame, ...p.stats, avgAhead: +(p.aheadSum / p.views).toFixed(1), back: p.back, revived: p.revived }));
  for (const p of all) {
    fair(p); assert.ok(p.back <= p.confirmed.round + 1, `the picture ran backwards ${p.back} times`); // the end of a round may correct it assert.equal(p.revived, 0, 'a knockout was shown and taken back');
    assert.equal(p.result.result, all[0].result.result); assert.ok(p.result.verified); assert.equal(p.result.reason, 0);
    assert.equal(p.storage.size(), 0);
  }
});

test('who comes late waits, a fifth is told the room is full, and who leaves does not stop the others', { timeout: 60000 }, async () => {
  const all = [];
  for (let i = 0; i < 3; i++) { all.push(await player(server.url, CHARS[i % 2], 2, 'GGGG', `P${i}`)); await until('in the room', () => all[i].lobby, 3000); }
  all[1].begin(); await sleep(400);
  assert.ok(all.every((p) => p.status === 'queued'), 'only the host starts');
  await begin(all); await until('match', () => all.every((p) => p.status === 'playing'), 5000);

  const late = await player(server.url, CHARS[0], 2, 'GGGG', 'LATE');
  await until('told of the fight', () => late.lobby?.fighting === 3 && late.lobby.members.length === 1, 3000);
  all[2].leave();
  await until('gone', () => all[0].confirmed?.p[2].health === 0, 15000);
  assert.ok(all[0].status === 'playing' && all[1].status === 'playing');
  const again = await player(server.url, CHARS[1], 2, 'GGGG', 'P2');
  await until('together', () => late.lobby.members.length === 2 && again.lobby?.you === 1, 3000);
  all[0].leave(); await until('last one left wins', () => all[1].status === 'over', 15000);
  assert.equal(all[1].result.result, 2);
  fair(all[1]);

  // A full room starts by itself, and has no place for a fifth.
  const more = [late, again];
  for (const name of ['X', 'Y']) more.push(await player(server.url, CHARS[0], 2, 'GGGG', name));
  await until('counts down', () => more.every((p) => p.lobby?.members.length === 4 && p.lobby.seconds > 0), 5000);
  const fifth = await player(server.url, CHARS[0], 2, 'GGGG', 'FIFTH');
  await until('turned away', () => fifth.status === 'failed', 3000);
  assert.equal(fifth.failure, 'room_full');
  await until('starts', () => more.every((p) => p.status === 'playing'), 8000);
  assert.equal(new Set(more.map((p) => p.seed)).size, 1);
});
