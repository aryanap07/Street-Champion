import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS, RATE, chord, pitch, renderSong } from '../../js/synth.js';
import { SONGS } from '../../js/music.js';

const peak = (b) => b.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const rms = (b) => Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length);

for (const [name, song] of Object.entries(SONGS)) {
  test(`${name} renders cleanly`, (t) => {
    const t0 = performance.now(), [l, r] = renderSong(song);
    t.diagnostic(`${(l.length / RATE).toFixed(1)} s in ${(performance.now() - t0).toFixed(0)} ms, peak ${peak(l).toFixed(2)}, rms ${rms(l).toFixed(3)}`);
    for (const ch of [l, r]) {
      assert.ok(ch.every(Number.isFinite));
      assert.ok(peak(ch) > 0.3 && peak(ch) <= 1);
      assert.ok(rms(ch) > 0.05 && rms(ch) < 0.4, `rms ${rms(ch)}`);
    }
    if (!song.once) assert.ok(Math.abs(l[0] - l[l.length - 1]) < 0.35, 'the loop has no jump at its seam');
  });
  test(`${name}: downbeats of the tune belong to their chords`, () => {
    const chords = song.chords.split(' ');
    for (const track of song.tracks) {
      const cells = (track.notes ?? '').replace(/\|/g, ' ').trim().split(/\s+/);
      if (cells.length !== chords.length * 16) continue;
      let inside = 0, total = 0;
      cells.forEach((c, i) => {
        if (!/^[a-g]/.test(c) || i % 8) return;
        const { root, tones } = chord(chords[Math.floor(i / 16)]);
        total++;
        if ([...tones, 10, 2].some((x) => (pitch(c) - root - x) % 12 === 0)) inside++;
      });
      assert.ok(inside >= total * 0.85, `${inside} of ${total}`);
    }
  });
}
test('effects are short, audible and within range', () => {
  for (const [name, make] of Object.entries(EFFECTS)) {
    const b = make();
    assert.ok(peak(b) > 0.1 && peak(b) < 2.6, `${name} peak ${peak(b)}`);
    assert.ok(b.length < RATE * 2, name);
  }
});
