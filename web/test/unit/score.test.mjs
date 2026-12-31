// Health, damage, rounds and score: a referee that knows only the move data and the written rules
// watches whole matches, and the fight screen must tell the same story.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WEB, newSim } from '../helpers.mjs';
import { ACT, MOVE, MOVE_IDS, PHASE, ROSTER } from '../../js/sim.js';
import { Video, W } from '../../js/gfx.js';
import { C, loadPalettes } from '../../js/ui.js';
import { portrait } from '../../js/art/portraits.js';
import { FightView, shares } from '../../js/fight.js';
import { LocalMatch } from '../../js/local.js';
import { createBot } from '../../js/bot.js';

const json = (n) => JSON.parse(readFileSync(`${WEB}data/${n}.json`)), rules = json('rules'), characters = ROSTER.map(json);
const moves = characters.map((d) => Object.fromEntries(d.moves.map((m) => [MOVE_IDS.indexOf(m.id), m])));
const screen = (match) => new FightView({ match, data: { rules, characters }, audio: { effect() {} }, options: { flash: true }, mode: 'practice', cards: match.chars.map((c) => [portrait(c), portrait(c, 'fury')]) });
// Stun runs down unless a new blow sets it. A light blow may set it to just what was left of a heavy one: then the attacker's own contact tells.
const newer = (p, o, act, foe, before) => p.action === act && (o.action !== act || (p.stun >= o.stun && p.stun > 0) || (foe.contact === (act === ACT.HITSTUN ? 1 : 2) && before.contact === 0));

// MATCHES=3000 FIRST=1000000 runs a longer watch with other matches.
const { MATCHES = 60, FIRST = 0 } = process.env;

// The second range once ended a combo with a knockout on a frame that the screen did not show.
for (const [first, matches] of [[Number(FIRST), Number(MATCHES)], [2000000, 2]]) test(`damage, health, clock, rounds, score and combos follow the written rules, from match ${first}`, async () => {
  const sim = await newSim(), seen = { hit: 0, block: 0, throw: 0, combo: 0, ko: 0, time: 0, drawn: 0, long: 0 };
  let q = 4242 + first;
  const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648;
  const kinds = [() => createBot(3, rnd), () => { let c, n = 0; return () => { if (n-- <= 0) { c = { buttons: Math.floor(rnd() * 32), move: Math.floor(rnd() * 6) }; n = Math.floor(rnd() * 14); } return c; }; }, () => () => ({ buttons: 0, move: rnd() < 0.004 ? 1 + Math.floor(rnd() * 4) : 0 })];
  for (let k = first; k < first + matches; k++) {
    let now = 0, a = null;
    const match = new LocalMatch({ sim, chars: [k % 8, Math.floor(k / 8 + k) % 8], seed: BigInt(k), players: k % 20 === 19 ? [0, 1].map(() => () => ({ buttons: 0, move: 0 })) : [kinds[k % 3](), kinds[Math.floor(k / 3) % 3]()], now: () => now });
    const each = screen(match), pairs = screen(match), wins = [0, 0], run = [0, 0]; // pairs sees every second frame only
    while (match.status !== 'over') {
      now += 1000 / 60; match.view(now);
      const b = match.confirmed, at = `match ${k} frame ${b.frame}`;
      each.update(b); if (b.frame % 2 === 0) pairs.update(b);
      if (a && b.frame === a.frame) continue;
      if (a && b.round !== a.round) {
        assert.equal(b.round, a.round + 1, at); assert.equal(b.roundTimer, rules.round_frames, at);
        for (const p of b.p) assert.equal(p.health, characters[p.char].health, at);
      } else if (a) for (const i of [0, 1]) {
        const p = b.p[i], o = a.p[i], foe = b.p[1 - i], lost = o.health - p.health, thrown = o.action === ACT.GRABBED && p.action === ACT.KNOCKDOWN;
        if (a.phase !== PHASE.FIGHT) assert.equal(lost, 0, `${at}: damage outside the fight`);
        else if (thrown || newer(p, o, ACT.HITSTUN, foe, a.p[1 - i])) {
          const ok = (thrown ? [MOVE.THROW] : [foe.move, a.p[1 - i].move]).some((id) => { const m = moves[foe.char][id]; return m && lost === Math.min(m.damage, o.health); });
          assert.ok(ok, `${at}: lost ${lost}`);
          run[1 - i] = !thrown && o.action === ACT.HITSTUN && o.stun > 1 ? run[1 - i] + 1 : 1;
          seen[thrown ? 'throw' : 'hit']++; if (run[1 - i] > 1) seen.combo++;
          assert.equal(each.combo[1 - i].n, run[1 - i], `${at}: hits in a row`);
        } else if (newer(p, o, ACT.BLOCKSTUN, foe, a.p[1 - i])) { // 12 of 100, never the last point
          assert.ok([foe.move, a.p[1 - i].move].some((id) => { const m = moves[foe.char][id]; return m && lost === Math.min(Math.floor(m.damage * 0.12), o.health - 1); }), `${at}: a block cost ${lost}`);
          seen.block++;
        } else assert.equal(lost, 0, `${at}: health changed without a hit`);
        if (b.frame % 2 === 0 && run[1 - i]) assert.equal(pairs.combo[1 - i].n, run[1 - i], `${at}: hits in a row, at half the pictures`);
      }
      if (a?.phase === PHASE.FIGHT) {
        assert.equal(b.roundTimer, a.roundTimer - 1, at);
        const [x, y] = b.p.map((p) => p.health);
        let won = 0;
        if (!x || !y) { won = x ? 1 : y ? 2 : 3; seen.ko++; } else if (!b.roundTimer) { const [X, Y] = b.p.map((p) => characters[p.char].health); won = x * Y > y * X ? 1 : y * X > x * Y ? 2 : 3; seen.time++; }
        assert.equal(b.phase !== PHASE.FIGHT, won !== 0, at);
        if (won) { assert.equal(b.roundResult, won, at); if (won < 3) wins[won - 1]++; else seen.drawn++; }
      }
      assert.deepEqual(b.p.map((p) => p.wins), wins, at);
      if (a && a.round !== b.round) run.fill(0);
      a = b;
    }
    assert.ok(Math.max(...wins) === 2 || (Math.max(...wins) < 2 && a.round === 5), `match ${k} ended ${wins} in round ${a.round}`);
    assert.equal(match.result.result, wins[0] > wins[1] ? 1 : wins[1] > wins[0] ? 2 : 3);
    if (a.round > 3) seen.long++;
  }
  if (matches >= 60) for (const [what, n] of Object.entries(seen)) assert.ok(n > 1, `too few to judge: ${what} ${n}`);
});

test('the fuller bar is ahead at time up, and a bar never gets health back', async () => {
  const sim = await newSim(), v = new Video();
  loadPalettes(v);
  const match = new LocalMatch({ sim, chars: [0, 1], seed: 1n, players: [], now: () => 0 }), f = screen(match);
  f.loadPalette(v);
  const state = (h0, h1) => { const s = structuredClone(match.confirmed); s.phase = PHASE.FIGHT; s.p[0].health = h0; s.p[1].health = h1; return s; };
  const width = (i) => { let n = 0; for (let k = 0; k < 140; k++) { const c = v.px[19 * W + (i ? W / 2 + 18 + k : W / 2 - 19 - k)]; if (c === C.YELLOW || c === C.ORANGE) n++; else break; } return n; };
  const show = (truth, ahead = truth) => { match.confirmed = truth; f.update(ahead); f.draw(v); return [width(0), width(1)]; };
  for (const [a, b] of [[950, 1100], [475, 550], [900, 1000], [500, 500], [600, 560], [1, 45], [0, 300]]) {
    const [x, y] = show(state(a, b));
    assert.ok(Math.sign(a / 950 - b / 1100) === Math.sign(x - y), `${a} to ${b} points, ${x} to ${y} pixels`);
    if (a) assert.equal(shares([a / 950, b / 1100])[0] === shares([a / 950, b / 1100])[1], a / 950 === b / 1100, `${shares([a / 950, b / 1100])}`);
    assert.equal(x > 0, a > 0);
  }
  assert.deepEqual(shares([1, 1]), ['100%', '100%']);
  assert.deepEqual(shares([500 / 950, 580 / 1100]), ['52.6%', '52.7%'], 'as many decimals as it takes');
  const before = show(state(800, 800)), guess = show(state(800, 800), state(800, 650));
  assert.deepEqual(guess, before, 'a blow the server has not counted');
});
