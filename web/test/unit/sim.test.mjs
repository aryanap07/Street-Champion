import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROSTER } from '../../js/sim.js';
import { fixture, newSim, script, ROOT, WEB } from '../helpers.mjs';

const sim = await newSim();
const M64 = (1n << 64n) - 1n;
const hex = (v) => v.toString(16).padStart(16, '0');

for (const t of fixture('sim.json')) {
  test(`WebAssembly plays ${t.name} exactly like native Go (${t.frames} frames)`, () => {
    assert.ok(sim.create(2, BigInt(`0x${t.seed}`), t.chars));
    let digest = 0xcbf29ce484222325n;
    const sums = [];
    for (let f = 0; f < t.frames; f++) {
      const e = script(f, t.salt, t.chars.length);
      e.forfeit = t.forfeits[f] ?? 0;
      sim.step(2, 2, e);
      const sum = sim.checksum(2);
      digest = ((digest ^ sum) * 0x100000001b3n) & M64;
      if ((f + 1) % t.every === 0) sums.push(hex(sum));
    }
    assert.deepEqual(sums, t.sums);
    assert.equal(hex(digest), t.digest);
    assert.equal(sim.view(2).phase, 3);
  });
}
test('states survive a round trip and bad ones are refused', () => {
  sim.create(2, 1n, [0, 1]);
  const raw = sim.save(2), sum = sim.checksum(2);
  assert.ok(sim.load(3, raw));
  assert.equal(sim.checksum(3), sum);
  raw[44] = 9; // unknown character
  assert.ok(!sim.load(3, raw));
  assert.equal(sim.checksum(3), sum, 'a refused state changes nothing');
  assert.ok(!sim.create(2, 1n, [0, ROSTER.length]));
});
test('the shipped data files are the server\'s', () => {
  const names = ['rules', ...ROSTER];
  const fnv = (b) => b.reduce((h, c) => ((h ^ BigInt(c)) * 0x100000001b3n) & M64, 0xcbf29ce484222325n);
  const files = names.map((n) => readFileSync(`${WEB}data/${n}.json`));
  names.forEach((n, i) => assert.ok(files[i].equals(readFileSync(`${ROOT}internal/gamedata/data/${n}.json`)), n));
  let h = fnv(files[0]);
  for (const f of files.slice(1)) h = ((h ^ fnv(f)) * 0x100000001b3n) & M64;
  assert.equal(sim.dataHash, hex(h));
});
