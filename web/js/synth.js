// A small software sound board: two-operator FM voices with feedback, a noise channel and a kit of
// low-rate, 8-bit drum samples. It renders songs and effects to PCM once; nothing is sampled from
// anywhere. Runs in a worker in the browser and directly in Node for the tests.
export const RATE = 26000;

const TABLE = new Float32Array(4096).map((_, i) => Math.sin((i / 4096) * 2 * Math.PI));
const sine = (phase) => TABLE[((phase % 1) * 4096 + 4096) & 4095]; // phase in turns
const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function pitch(name) { // 'c#4' -> MIDI number
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function noiseSource(seed = 0x5a5a) { // a shift register, as sound chips have
  let r = seed;
  return () => { r = (r >>> 1) ^ (-(r & 1) & 0xb400); return (r & 1 ? 1 : -1) * 0.6 + ((r >> 4) & 7) / 14 - 0.25; };
}

// Patches: mul is the modulator's frequency ratio, mod its depth, md its decay, fb feedback,
// then the carrier's attack, decay, sustain and release in seconds. det adds a detuned twin.
const PATCH = {
  bass: { mul: 1, mod: 0.36, md: 0.12, fb: 0.35, a: 0.002, d: 0.22, s: 0.45, r: 0.04, vol: 0.34 },
  slap: { mul: 3, mod: 0.5, md: 0.05, fb: 0.3, a: 0.001, d: 0.14, s: 0.25, r: 0.03, vol: 0.32 },
  lead: { mul: 2, mod: 0.26, md: 0.6, fb: 0.4, a: 0.008, d: 0.5, s: 0.65, r: 0.08, vol: 0.2, vib: 0.006, det: 0.004 },
  brass: { mul: 1, mod: 0.42, md: 0.4, fb: 0.5, a: 0.02, d: 0.3, s: 0.6, r: 0.07, vol: 0.17, det: 0.005 },
  organ: { mul: 0.5, mod: 0.22, md: 9, fb: 0.1, a: 0.006, d: 0.2, s: 0.8, r: 0.05, vol: 0.14, vib: 0.004 },
  stab: { mul: 2, mod: 0.3, md: 0.1, fb: 0.45, a: 0.002, d: 0.13, s: 0.12, r: 0.05, vol: 0.11 },
  bell: { mul: 3.5, mod: 0.3, md: 0.7, fb: 0, a: 0.001, d: 0.9, s: 0, r: 0.3, vol: 0.13 },
  pluck: { mul: 4, mod: 0.2, md: 0.07, fb: 0.1, a: 0.001, d: 0.25, s: 0.05, r: 0.06, vol: 0.13 },
};

function voice(out, at, midi, seconds, p, vol = 1, pan = 0) {
  const f = hz(midi) / RATE, n = Math.floor(seconds * RATE), rel = Math.floor(p.r * RATE), end = Math.min(out[0].length - at, n + rel * 4);
  const l = p.vol * vol * Math.min(1, 1 - pan), r = p.vol * vol * Math.min(1, 1 + pan);
  const md = Math.exp(-1 / (p.md * RATE)), dd = Math.exp(-1 / (p.d * RATE)), rd = Math.exp(-1 / (p.r * RATE)), att = 1 / (p.a * RATE);
  let c = 0, c2 = 0, m = 0, last = 0, mod = p.mod, body = 1, rise = 0, level = 1;
  for (let i = 0; i < end; i++) {
    const vib = p.vib && i > RATE * 0.16 ? 1 + sine((i / RATE) * 5.6) * p.vib : 1;
    m += f * p.mul * vib;
    last = sine(m + last * p.fb * 0.5);
    const x = last * mod;
    c += f * vib;
    let y = sine(c + x);
    if (p.det) { c2 += f * vib * (1 + p.det); y = (y + sine(c2 + x * 0.8)) * 0.6; }
    mod *= md; body = p.s + (body - p.s) * dd; if (rise < 1) rise += att;
    if (i > n) level *= rd;
    y *= Math.min(1, rise) * body * level;
    out[0][at + i] += y * l; out[1][at + i] += y * r;
  }
}

// bits crushes a sample to the grain of an 8-bit PCM channel at a low rate.
function bits(buf, hold = 2, depth = 64) {
  for (let i = 0; i < buf.length; i++) buf[i] = i % hold ? buf[i - (i % hold)] : Math.round(buf[i] * depth) / depth;
  return buf;
}
// render builds a mono sample from a function of time.
function render(seconds, f, hold, depth) {
  const b = new Float32Array(Math.floor(seconds * RATE));
  for (let i = 0; i < b.length; i++) b[i] = f(i / RATE, i);
  const tail = Math.min(b.length, 200);
  for (let i = 0; i < tail; i++) b[b.length - 1 - i] *= i / tail;
  return bits(b, hold, depth);
}
function sweep(from, to, time) { // phase of a falling tone
  let p = 0;
  return (t) => { p += (to + (from - to) * Math.exp(-t / time)) / RATE; return p; };
}
function highpass(k) { let y = 0, x0 = 0; return (x) => { y = k * (y + x - x0); x0 = x; return y; }; }
function lowpass(k) { let y = 0; return (x) => (y += (x - y) * k); }

let kit;
function drums() {
  if (kit) return kit;
  const n = noiseSource(), hp = highpass(0.6), hp2 = highpass(0.35), lp = lowpass(0.5), p1 = sweep(210, 48, 0.035), p2 = sweep(330, 180, 0.03), p3 = sweep(260, 90, 0.09), p4 = sweep(190, 62, 0.1);
  kit = {
    k: [render(0.24, (t) => sine(p1(t)) * Math.exp(-t / 0.075) * 1.1 + n() * 0.3 * Math.exp(-t / 0.004)), 0.62, 0],
    s: [render(0.22, (t) => (sine(p2(t)) * 0.6 * Math.exp(-t / 0.05) + lp(n()) * 1.1 * Math.exp(-t / 0.06))), 0.42, 0],
    h: [render(0.05, (t) => hp2(n()) * Math.exp(-t / 0.013), 1), 0.22, 0.25],
    o: [render(0.24, (t) => hp2(n()) * Math.exp(-t / 0.08), 1), 0.18, 0.25],
    t: [render(0.28, (t) => sine(p3(t)) * Math.exp(-t / 0.1) + n() * 0.1 * Math.exp(-t / 0.02)), 0.46, -0.35],
    u: [render(0.32, (t) => sine(p4(t)) * Math.exp(-t / 0.12) + n() * 0.1 * Math.exp(-t / 0.02)), 0.5, 0.35],
    c: [render(1.3, (t) => hp(n()) * Math.exp(-t / 0.34), 1), 0.24, -0.15],
    w: [render(0.12, (t) => sine(t * 900) * Math.exp(-t / 0.02) * 0.8 + sine(t * 1370) * Math.exp(-t / 0.012) * 0.5), 0.3, 0.2],
  };
  return kit;
}
function hit(out, at, [buf, vol, pan]) {
  const l = vol * Math.min(1, 1 - pan), r = vol * Math.min(1, 1 + pan), n = Math.min(buf.length, out[0].length - at);
  for (let i = 0; i < n; i++) { out[0][at + i] += buf[i] * l; out[1][at + i] += buf[i] * r; }
}

const CHORDS = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], sus: [0, 5, 7], 5: [0, 7, 12], dim: [0, 3, 6], maj7: [0, 4, 7, 11] };
export function chord(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  if (!m || !CHORDS[m[2]]) throw new Error(`bad chord ${name}`);
  return { root: pitch(m[1].toLowerCase() + '2'), tones: CHORDS[m[2]] };
}

// renderSong plays a song description (see music.js). Loops are rendered with their tail folded
// back onto the beginning, so that the seam is silent.
export function renderSong(song) {
  const step = 60 / song.bpm / 4, chords = song.chords.trim().split(/\s+/), stepsTotal = chords.length * 16;
  const swing = song.swing ?? 0, at = (s) => Math.floor((s + (s % 2 ? swing : 0)) * step * RATE);
  const length = Math.floor(stepsTotal * step * RATE), tail = Math.floor(RATE * 1.6);
  const out = [new Float32Array(length + tail), new Float32Array(length + tail)];
  for (const track of song.tracks) {
    const p = PATCH[track.patch], cells = (track.notes ?? '').replace(/\|/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (track.drums) {
      const bars = track.drums;
      for (let s = 0; s < stepsTotal; s++) {
        const bar = bars[Math.floor(s / 16) % bars.length];
        for (const line of bar) { const d = drums()[line[s % 16]]; if (d) hit(out, at(s), d); }
      }
      continue;
    }
    if (cells.length % 16 || stepsTotal % cells.length) throw new Error(`${song.name}: ${track.patch} has ${cells.length} steps`);
    for (let s = 0; s < stepsTotal; s++) {
      const bar = Math.floor(s / 16);
      if (track.from !== undefined && (bar < track.from || bar >= track.to)) continue;
      const cell = cells[s % cells.length];
      if (cell === '.' || cell === '-') continue;
      let len = 1;
      while (s + len < stepsTotal && cells[(s + len) % cells.length] === '-') len++;
      const secs = len * step * (track.gate ?? 0.9), ch = chord(chords[bar]);
      let keys;
      if (/^[a-g]/.test(cell)) keys = [pitch(cell)];
      else if (cell === 'x') keys = ch.tones.map((t) => ch.root + t + 24);          // the whole chord
      else if (cell[0] === 't') { const i = Number(cell.slice(1)); keys = [ch.root + 24 + ch.tones[i % ch.tones.length] + 12 * Math.floor(i / ch.tones.length)]; } // a chord tone
      else keys = [ch.root + Number(cell)];                                         // semitones above the bass root
      keys.forEach((k, i) => voice(out, at(s), k + (track.octave ?? 0) * 12, secs, p, track.vol ?? 1, (track.pan ?? 0) + (keys.length > 1 ? (i - 1) * 0.2 : 0)));
    }
  }
  const mixed = out.map((ch) => {
    const r = new Float32Array(song.once ? length + tail : length);
    for (let i = 0; i < ch.length; i++) { if (i < r.length) r[i] += ch[i]; else r[i - r.length] += ch[i]; }
    for (let i = 0; i < r.length; i++) r[i] = Math.round(Math.tanh(r[i] * 1.15) * 2048) / 2048; // 12-bit output stage
    return r;
  });
  return mixed;
}

// EFFECTS are functions so that each owns its noise and phases.
export const EFFECTS = {
  move: () => render(0.05, (t) => (sine(t * 880) > 0 ? 0.3 : -0.3) * Math.exp(-t / 0.02), 1),
  ok: () => render(0.26, (t) => (sine(t * (t < 0.06 ? 988 : 1480)) > 0 ? 0.3 : -0.3) * Math.exp(-(t < 0.06 ? t : t - 0.06) / 0.07), 1),
  back: () => render(0.16, (t) => (sine(t * (t < 0.05 ? 494 : 330)) > 0 ? 0.3 : -0.3) * Math.exp(-t / 0.06), 1),
  start: () => { let p = 0; return render(0.7, (t) => { const f = [523, 659, 784, 1047, 1319][Math.min(4, Math.floor(t / 0.06))]; p += f / RATE; return sine(p + sine(p * 2) * 0.2) * 0.5 * Math.exp(-Math.max(0, t - 0.24) / 0.13); }, 1); },
  whiff: () => { const n = noiseSource(), lp = lowpass(0.35), hp = highpass(0.8); return render(0.13, (t) => hp(lp(n())) * Math.sin((t / 0.13) * Math.PI) ** 2 * 0.5); },
  whiffBig: () => { const n = noiseSource(), hp = highpass(0.85); let y = 0; return render(0.24, (t) => { const k = 0.08 + 0.3 * Math.sin((t / 0.24) * Math.PI); y += (n() - y) * k; return hp(y) * Math.sin((t / 0.24) * Math.PI) ** 1.5 * 1.1; }); },
  hit: () => { const n = noiseSource(), lp = lowpass(0.55), p = sweep(320, 90, 0.03); return render(0.17, (t) => lp(n()) * Math.exp(-t / 0.03) * 1.1 + sine(p(t)) * Math.exp(-t / 0.05) * 0.8); },
  hitBig: () => { const n = noiseSource(0x1d3), lp = lowpass(0.4), p = sweep(260, 46, 0.05); return render(0.42, (t) => lp(n()) * (Math.exp(-t / 0.05) + (t > 0.03 ? 0.5 * Math.exp(-(t - 0.03) / 0.09) : 0)) * 1.1 + sine(p(t)) * Math.exp(-t / 0.13), 3, 40); },
  block: () => { const n = noiseSource(), hp = highpass(0.7), p = sweep(700, 380, 0.02); return render(0.15, (t) => sine(p(t) + sine(t * 1500) * 0.3) * Math.exp(-t / 0.035) * 0.6 + hp(n()) * 0.4 * Math.exp(-t / 0.018)); },
  grab: () => { const n = noiseSource(), lp = lowpass(0.25); return render(0.16, (t) => lp(n()) * (Math.exp(-t / 0.02) + (t > 0.07 ? Math.exp(-(t - 0.07) / 0.02) : 0)) * 1.3); },
  tech: () => render(0.3, (t) => (sine(t * 1244 + sine(t * 3100) * 0.35) * 0.5 + sine(t * 1866) * 0.3) * Math.exp(-t / 0.08)),
  slam: () => { const n = noiseSource(0x77), lp = lowpass(0.14), p = sweep(150, 38, 0.06); return render(0.5, (t) => sine(p(t)) * Math.exp(-t / 0.14) * 1.1 + lp(n()) * 1.6 * Math.exp(-t / 0.08), 3, 40); },
  jump: () => { const p = sweep(190, 420, 0.07); return render(0.12, (t) => sine(p(t)) * 0.35 * Math.exp(-t / 0.06)); },
  land: () => { const n = noiseSource(), lp = lowpass(0.12); return render(0.1, (t) => lp(n()) * Math.exp(-t / 0.025) * 1.5); },
  ko: () => { const n = noiseSource(0x3c3), lp = lowpass(0.2), p = sweep(420, 30, 0.22); return render(1.3, (t) => sine(p(t) + sine(t * 61) * 0.4) * Math.exp(-t / 0.4) * 0.95 + lp(n()) * Math.exp(-t / 0.22) * 1.4, 3, 40); },
  bell: () => render(1.8, (t) => (sine(t * 1046 + sine(t * 2830) * 0.3 * Math.exp(-t / 0.4)) * 0.4 + sine(t * 1575) * 0.2 + sine(t * 523) * 0.2) * Math.exp(-t / 0.5), 1, 128), // a ship's bell opens the round
  tick: () => render(0.06, (t) => (sine(t * 1320) > 0 ? 0.28 : -0.28) * Math.exp(-t / 0.02), 1),
  slamText: () => { const n = noiseSource(0x99), lp = lowpass(0.3), p = sweep(500, 60, 0.05); return render(0.35, (t) => (sine(p(t)) * 0.8 + lp(n()) * 0.9) * Math.exp(-t / 0.08)); },
};
