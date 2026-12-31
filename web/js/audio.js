// Plays what synth.js renders. Browsers allow sound only after a key press, so everything asked
// for before that is remembered and started then.
import { EFFECTS, RATE } from './synth.js';
import { SONGS } from './music.js';

export class Audio {
  constructor() {
    this.pcm = new Map();
    this.buffers = new Map();
    this.ctx = null;
    this.music = null;      // {name, source}
    this.wanted = null;
    this.levels = { music: 7, sound: 8 };
    this.voices = [];
  }
  // load renders everything and reports progress. It never fails: without a worker or without
  // audio support the game is silent.
  load(progress) {
    const jobs = [...Object.keys(EFFECTS).map((name) => ({ kind: 'effect', name })), ...['title', 'select', 'quay', 'tallow', 'midnight', 'versus', 'win', 'lose'].map((name) => ({ kind: 'song', name }))];
    this.total = jobs.length;
    return new Promise((done) => {
      let left = jobs.length, worker;
      try { worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' }); } catch { done(); return; }
      worker.onmessage = ({ data }) => {
        this.pcm.set(data.name, data.channels);
        progress?.(jobs.length - --left, jobs.length);
        if (this.wanted === data.name) this.play(data.name);
        if (!left) { worker.terminate(); done(); }
      };
      worker.onerror = () => done();
      for (const j of jobs) worker.postMessage(j);
    });
  }
  // unlock is called on every key press; the first one creates the context.
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const Ctx = globalThis.AudioContext;
    if (!Ctx) return;
    try { this.ctx = new Ctx(); } catch { return; } // no device: silent, and tried again at the next key
    this.musicGain = this.ctx.createGain(); this.soundGain = this.ctx.createGain();
    // Several blows over the music add up to more than full scale. A limiter rounds that off
    // instead of letting the output clip.
    const limit = this.ctx.createDynamicsCompressor(), out = this.ctx.createGain();
    limit.threshold.value = -12; limit.knee.value = 6; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.12;
    out.gain.value = 0.95; // takes back the level that a compressor adds by itself
    this.musicGain.connect(limit); this.soundGain.connect(limit); limit.connect(out).connect(this.ctx.destination);
    this.setLevels(this.levels);
    if (this.wanted) this.play(this.wanted);
  }
  setLevels(levels) {
    this.levels = levels;
    if (!this.ctx) return;
    this.musicGain.gain.value = (levels.music / 10) ** 1.6 * 0.6;
    this.soundGain.gain.value = (levels.sound / 10) ** 1.6 * 0.9;
  }
  #buffer(name) {
    if (!this.buffers.has(name)) {
      const ch = this.pcm.get(name);
      if (!ch) return null;
      const b = this.ctx.createBuffer(ch.length, ch[0].length, RATE);
      ch.forEach((d, i) => b.copyToChannel(d, i));
      this.buffers.set(name, b);
    }
    return this.buffers.get(name);
  }
  // play switches the music; the same song keeps running.
  play(name) {
    this.wanted = name;
    if (!this.ctx || (this.music?.name === name && !SONGS[name]?.once)) return;
    this.stopSource();
    if (!name) return;
    const buffer = this.#buffer(name);
    if (!buffer) return; // starts when the worker delivers it
    const source = this.ctx.createBufferSource();
    source.buffer = buffer; source.loop = !SONGS[name].once;
    source.connect(this.musicGain); source.start();
    this.music = { name, source };
    if (SONGS[name].once) this.wanted = null;
  }
  stopSource() { try { this.music?.source.stop(); } catch { /* it had ended */ } this.music = null; }
  stop() { this.wanted = null; if (this.ctx) this.stopSource(); }
  // effect plays a sound at a screen position from -1 to 1.
  effect(name, pan = 0, rate = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const buffer = this.#buffer(name);
    if (!buffer) return;
    const source = this.ctx.createBufferSource(), p = this.ctx.createStereoPanner();
    source.buffer = buffer; source.playbackRate.value = rate; p.pan.value = Math.max(-0.7, Math.min(0.7, pan));
    source.connect(p).connect(this.soundGain); source.start();
    this.voices.push(source);
    if (this.voices.length > 8) { try { this.voices.shift().stop(); } catch { /* it had ended */ } }
  }
}
