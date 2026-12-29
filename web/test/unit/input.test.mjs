import test from 'node:test';
import assert from 'node:assert/strict';
import { Input, PRESETS } from '../../js/input.js';
import { Clock } from '../../js/clock.js';

const moves = (inp, n) => Array.from({ length: n }, () => inp.sample().move);

test('a tap shorter than a frame is not lost', () => {
  const i = new Input();
  i.keyDown('KeyU'); i.keyUp('KeyU');
  assert.deepEqual(moves(i, 3), [1, 0, 0]);
});
test('a double tap gives two presses with a gap', () => {
  const i = new Input();
  for (let k = 0; k < 2; k++) { i.keyDown('KeyU'); i.keyUp('KeyU'); }
  assert.deepEqual(moves(i, 4), [1, 0, 1, 0]);
});
test('a held button repeats its move, a second button takes over', () => {
  const i = new Input();
  i.keyDown('KeyU');
  assert.deepEqual(moves(i, 3), [1, 1, 1]);
  i.keyDown('KeyK');
  assert.deepEqual(moves(i, 2), [4, 4]);
  i.keyUp('KeyK');
  assert.deepEqual(moves(i, 2), [0, 0], 'the older button does not fire again');
});
test('directions and block are a mask, and blur releases everything', () => {
  const i = new Input(PRESETS.B);
  i.keyDown('ArrowDown'); i.keyDown('ArrowLeft'); i.keyDown('Space');
  assert.equal(i.sample().buttons, 1 | 8 | 16);
  i.releaseAll();
  assert.deepEqual(i.sample(), { buttons: 0, move: 0 });
});
test('gamepad presses are edges', () => {
  const i = new Input();
  const pad = (...on) => ({ connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, k) => ({ pressed: on.includes(k) })) });
  i.pollPads([pad(2, 14)]);
  assert.deepEqual(i.sample(), { buttons: 1, move: 1 });
  i.pollPads([pad()]);
  assert.deepEqual(i.sample(), { buttons: 0, move: 0 });
});
test('the clock aims the input delay ahead of the arrival frame', () => {
  const c = new Clock(1000 / 60), t0 = 5000;
  // Snapshots of frame f leave the server at f ticks and take 40 ms.
  for (let f = 0; f < 120; f++) c.snapshot(t0 + f * c.tick + 40, f);
  c.pong(t0 + 100, t0 + 20, 4); // sent at 1.2 ticks, there at 3.6: frame 3 is done, 4 is next
  const now = t0 + 130 * c.tick + 1;
  // A message sent now arrives 40 ms (2.4 ticks) later, when frame 132 has been simulated.
  assert.equal(c.arrivalFrame(now), 133);
  assert.equal(c.target(now, 3), 136);
});

test('a page that reads its replies late does not aim too far ahead', () => {
  // No distance at all to the server, but messages wait until the page has drawn: 30 ms of every 33.
  const c = new Clock(1000 / 60), t0 = 5000, read = (at) => Math.max(at, Math.floor((at - t0) / 33) * 33 + t0 + 30);
  const events = [];
  for (let f = 0; f < 600; f++) { const at = t0 + (f + 1) * c.tick; events.push([read(at), () => c.snapshot(read(at), f)]); }
  for (let k = 0; k < 20; k++) { const sent = t0 + 31 + k * 495; events.push([read(sent + 3), () => c.pong(read(sent + 3), sent, Math.floor((sent + 1 - t0) / c.tick))]); }
  for (const [, go] of events.sort((a, b) => a[0] - b[0])) go();
  const now = t0 + 9900, real = Math.floor((now - t0) / c.tick);
  assert.ok(c.rtt.value > 25, 'the round trip looks long');
  assert.ok(Math.abs(c.arrivalFrame(now) - real) <= 1, `aims at ${c.arrivalFrame(now)}, the server is at ${real}`);
});

test('keys that work the menus cannot become fighting keys', () => {
  const i = new Input(), got = [];
  i.capture = (code) => got.push(code);
  for (const code of ['Enter', 'NumpadEnter', 'Backspace', 'Tab']) i.keyDown(code);
  assert.deepEqual(got, []);
  i.keyDown('KeyR');
  assert.deepEqual(got, ['KeyR']);
});

test('the governor lowers a picture that is too slow, and only while that helps', async () => {
  const { Governor } = await import('../../js/crt.js');
  const run = (cost) => { const tube = { strain: 0, resize() {} }, g = new Governor(tube); for (let i = 0; i < 2000; i++) g.frame(cost(tube.strain)); return tube.strain; };
  assert.equal(run(() => 16.7), 0);
  assert.equal(run((s) => [80, 30, 17][s]), 2);
  assert.equal(run((s) => [40, 17, 17][s]), 1);
  assert.equal(run(() => 33.3), 0, 'a 30 Hz display keeps its full picture');
});
