import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { WEB, newSim } from '../helpers.mjs';
import { Video, W } from '../../js/gfx.js';
import { big, loadPalettes, namesOf, wrap } from '../../js/ui.js';
import { hasGlyph } from '../../js/font.js';
import { poseFor, poseNames, sprite, FIGHTERS } from '../../js/anim.js';
import { ACT, MOVE_IDS, PHASE } from '../../js/sim.js';
import { portrait } from '../../js/art/portraits.js';
import { FightView } from '../../js/fight.js';
import { LocalMatch } from '../../js/local.js';
import { createBot } from '../../js/bot.js';
import * as screens from '../../js/screens.js';
import { serverURL } from '../../js/main.js';
import { PRESETS } from '../../js/input.js';

const json = (n) => JSON.parse(readFileSync(`${WEB}data/${n}.json`));
const data = { rules: json('rules'), characters: [json('ossa_vane'), json('brug_tallow')] };
const served = [...readdirSync(WEB, { recursive: true })].map(String).filter((f) => /\.(js|html|css|svg)$/.test(f) && !/^(test|\.build)/.test(f));
const seeded = (r) => () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;

test('every pose bakes, and uses only its fighter\'s colours', () => {
  for (const c of [0, 1]) for (const n of poseNames(c)) {
    const s = sprite(c, n);
    assert.ok(s.w > 10 && s.h > 10 && s.px.some((p) => p), `${c} ${n}`);
    assert.ok(s.px.every((p) => p < FIGHTERS[c].PALETTES[0].length), `${c} ${n}: colour out of range`);
    assert.ok(s.w < 180 && s.h < 170, `${c} ${n}: ${s.w}x${s.h}`);
  }
  for (const c of [0, 1]) for (const m of ['set', 'win', 'lose']) assert.ok(portrait(c, m).px.every((p) => p < 32));
});

test('the two names in a match always differ, and fit', () => {
  assert.notEqual(data.characters[0].name, data.characters[1].name);
  assert.deepEqual(namesOf(data.characters, [0, 1]), ['Ossa Vane', 'Brug Tallow'], 'the names of the data, as they are');
  for (const chars of [[0, 1], [1, 0], [0, 0], [1, 1]]) {
    const [a, b] = namesOf(data.characters, chars);
    assert.notEqual(a, b);
    for (const n of [a, b]) {
      assert.ok(big(n, 32).w <= W, `${n}: ${big(n, 32).w} wide when it wins`);
      const card = big(n, chars[0] === chars[1] ? 14 : 17, { depth: 2 }).w;
      assert.ok(card <= 172, `${n}: ${card} wide on its half of the versus card`);
      assert.ok(n.length * 8 <= 107, `${n}: runs into the lamps of the rounds won`);
    }
  }
});

test('every attack is drawn exactly as far as it reaches, on the ground and in the air', () => {
  data.characters.forEach((d, c) => {
    const moves = Object.fromEntries(d.moves.map((m) => [MOVE_IDS.indexOf(m.id), m]));
    for (const m of d.moves) for (const air of m.air_usable ? [false, true] : [false]) {
      const p = { x: 0, y: air ? 9000 : 0, vy: 0, char: c, action: ACT.MOVE, move: MOVE_IDS.indexOf(m.id), actionFrame: m.startup, facing: 1, contact: 0 };
      const { name } = poseFor({ phase: PHASE.FIGHT, round: 2, p: [p, p] }, 0, moves, { age: 0 }, 0), s = sprite(c, name);
      const reach = Math.max(...m.frames.flatMap((f) => (f.hit ?? []).map((h) => h[0] + h[2])));
      assert.ok(Math.abs(s.w - s.ox - reach) <= 3, `${d.id} ${m.id}: data ${reach}, drawn ${s.w - s.ox}`);
    }
  });
});

test('whole bot matches draw without error in all pairings', async () => {
  const sim = await newSim(), v = new Video(); loadPalettes(v);
  for (const [n, chars] of [[0, 1], [1, 0], [0, 0], [1, 1]].entries()) {
    let now = 0; const rnd = seeded(n + 5), heard = new Set();
    const m = new LocalMatch({ sim, chars, seed: BigInt(n), players: [createBot(n % 4, rnd), createBot(3, rnd)], now: () => now });
    const f = new FightView({ match: m, data, audio: { effect: (e) => heard.add(e) }, options: { flash: n % 2 === 0 }, mode: 'practice', cards: chars.map((c) => portrait(c, 'set')) });
    f.loadPalette(v); f.boxes = n === 1;
    for (let t = 0; m.status !== 'over'; t++) {
      assert.ok(t < 60 * 210, 'match ends');
      now += 1000 / 60; f.update(m.view(now));
      if (t % 9 === 0) f.draw(v);
      const own = m.view(now)?.p[0].x / 256 - f.cam;
      if (f.cam !== null) assert.ok(own > 20 && own < W - 20, `own fighter on screen: ${own}`);
    }
    assert.ok(m.result.result >= 1 && m.result.result <= 3);
    for (const e of ['bell', 'ko', 'hit']) assert.ok(heard.has(e) || e !== 'bell', e);
  }
});

test('every screen draws, and all its text exists in the font and fits', async () => {
  const sim = await newSim(), v = new Video(); loadPalettes(v);
  const input = { keys: PRESETS.B, sample: () => ({ buttons: 0, move: 0 }), clearPresses() {}, down: new Set() };
  const audio = { play() {}, stop() {}, effect() {}, load: async () => {} };
  const app = { sim, data, input, audio, options: { look: 0, music: 7, sound: 8, level: 1, preset: 'B', flash: true, keys: PRESETS.B }, attract: 0, go() {}, booted() {}, connect: () => ({ status: 'queued', leave() {} }) };
  const info = { result: 1, slot: 0, chars: [0, 1], seed: 3n, wins: [2, 1] };
  const all = [new screens.Boot(app), new screens.Title(app), new screens.Menu(app), new screens.Select(app, 'online'), new screens.Select(app, 'practice'), new screens.Queue(app, 1), new screens.Versus(app, [1, 0]),
    new screens.Demo(app), new screens.HowTo(app), new screens.HowTo(app, true), new screens.Options(app), new screens.Message(app, 'gone'), new screens.Message(app, 'whatever'),
    ...[0, 1, 2].flatMap((n) => ['online', 'practice'].map((mode) => new screens.Result(app, { ...info, mode, result: n + 1, seed: BigInt(n) })))];
  for (const s of all) { s.t = 0; s.enter?.(v); for (; s.t < 900; s.t++) { s.update?.(s.t * 17); if (s.t % 45 === 0) s.draw(v, s.t); } }
  const how = new screens.HowTo(app); how.enter(v); how.page = 1; how.draw(v, 5);
  for (const c of data.characters) for (const line of wrap(c.blurb, 44)) { assert.ok(line.length <= 46); for (const ch of line.toUpperCase()) assert.ok(ch === ' ' || hasGlyph(ch), ch); }
  const text = readFileSync(`${WEB}js/screens.js`, 'utf8') + readFileSync(`${WEB}js/fight.js`, 'utf8');
  for (const [, s] of text.matchAll(/'([A-Z][A-Z0-9 ,.:'?!()\-/\\>]{5,})'/g)) for (const ch of s.replaceAll('\\', '')) assert.ok(ch === ' ' || hasGlyph(ch), `${ch} in ${s}`);
});

// Compares the host, not the text: 'wss://play.example.com.evil.net' must not pass as the game's own address.
const playHost = (u) => { try { const p = new URL(u); return p.protocol === 'wss:' && p.host === 'play.example.com'; } catch { return false; } };

test('nothing is loaded from elsewhere', () => {
  for (const f of served) for (const [url] of readFileSync(WEB + f, 'utf8').matchAll(/\b(?:https?|wss?):\/\/[^\s'"`)]+/g)) {
    const known = url.startsWith('http://www.w3.org/2000/svg') || playHost(url) || (f === 'js/main.js' && url.startsWith('ws://${location.hostname}')) || (f === 'wasm_exec.js') || f === 'serve.mjs';
    assert.ok(known, `${f}: ${url}`);
  }
  // docs/ holds the pictures of the README; the game must not use them.
  for (const f of served) assert.ok(!/\bdocs\//.test(readFileSync(WEB + f, 'utf8')), `${f} uses docs/`);
  assert.ok(!readdirSync(WEB, { recursive: true }).map(String).some((f) => !/^(\.build|test|docs)\b/.test(f) && /\.(png|jpe?g|gif|webp|mp3|ogg|wav|ttf|woff2?)$/.test(f)));
});

test('the token is neither logged nor shown', () => {
  for (const f of served.filter((n) => n !== 'wasm_exec.js')) {
    const src = readFileSync(WEB + f, 'utf8');
    assert.ok(!/console\./.test(src), `${f} writes to the console`);
    if (f !== 'js/session.js' && f !== 'js/proto.js') assert.ok(!/\.token\b|#token/.test(src), `${f} touches the token`);
  }
});

test('the server address cannot be set by a link, except on this machine', () => {
  const at = (s) => serverURL(new URL(s), '');
  assert.equal(at('https://game.test/?server=ws://evil.test/ws'), 'wss://game.test/ws');
  assert.equal(at('http://localhost:8000/?server=ws://evil.test/ws'), 'ws://localhost:8080/ws');
  assert.equal(at('http://localhost:8000/?server=wss://localhost.evil.test/ws'), 'ws://localhost:8080/ws');
  assert.equal(at('http://localhost:8000/?server=ws://127.0.0.1:9/ws'), 'ws://127.0.0.1:9/ws');
  assert.equal(serverURL(new URL('https://game.test/'), 'wss://play.example.com/ws'), 'wss://play.example.com/ws');
});
