import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../helpers.mjs';
import { decodeServer, decodeState, encodeBegin, encodeInput, encodePing, encodeReport, ProtocolError } from '../../js/proto.js';

const fx = fixture('proto.json');
const bytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const hex = (b) => Buffer.from(b).toString('hex');
const plain = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? x.toString(16).padStart(16, '0') : x)));

for (const m of fx.server) {
  test(`decodes ${m.name} as Go encodes it`, () => {
    const got = decodeServer(bytes(m.hex));
    if (m.name.startsWith('fullState')) { got.state = decodeState(got.raw); delete got.raw; }
    assert.deepEqual(plain(got), m.want);
  });
  test(`rejects a damaged ${m.name}`, () => {
    const b = bytes(m.hex);
    assert.throws(() => decodeServer(b.slice(0, -1)), ProtocolError);
    // One byte more may be another player here, but not three.
    const more = /matchStart|names/.test(m.name) ? [255, 255, 255] : [0];
    assert.throws(() => decodeServer(Uint8Array.of(...b, ...more)), ProtocolError);
    assert.throws(() => decodeServer(Uint8Array.of(2, ...b.slice(1))), ProtocolError);
  });
}
test('encodes client messages as Go does', () => {
  const by = Object.fromEntries(fx.client.map((m) => [m.name, m]));
  assert.equal(hex(encodeBegin()), by.begin.hex);
  assert.equal(hex(encodeInput(70001, 24, 4)), by.input.hex);
  assert.equal(hex(encodeReport(640, by.report.want.sums.map((s) => BigInt(`0x${s}`)))), by.report.hex);
  assert.equal(hex(encodePing(3, 2 ** 40 + 5)), by.ping.hex);
  assert.throws(() => encodeReport(0, []), RangeError);
});
test('unknown types and tiny messages are refused', () => {
  for (const b of [[], [1], [1, 0x99], [1, 0x01, 0, 0]]) assert.throws(() => decodeServer(Uint8Array.from(b)), ProtocolError);
});
