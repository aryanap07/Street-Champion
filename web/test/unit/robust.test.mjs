// The client against broken servers, and the quality of the computer opponent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WEB, memoryStorage, newSim } from '../helpers.mjs';
import { ProtocolError, decodeServer } from '../../js/proto.js';
import { Session, tokenStore } from '../../js/session.js';
import { FOLLOW, PACE, REACH, createBot } from '../../js/bot.js';
import { LocalMatch } from '../../js/local.js';
import { ACT, BTN, MOVE, MOVE_IDS, ROSTER } from '../../js/sim.js';
import { Input, keyLabel } from '../../js/input.js';
import { hasGlyph } from '../../js/font.js';


const dice = (seed) => (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); };

test('random bytes only ever raise ProtocolError', () => {
  const r = dice(99), sizes = [55, 31, 99, 18, 16, 4, 5, 9];
  let good = 0;
  for (let i = 0; i < 100000; i++) {
    const b = Uint8Array.from({ length: r(3) ? sizes[r(8)] : r(120) }, () => (r(4) ? r(7) : r(256)));
    if (r(9)) { b[0] = 1; b[1] = 0x80 + r(9); }
    try { decodeServer(b); good++; } catch (e) { assert.ok(e instanceof ProtocolError, String(e)); }
  }
  assert.ok(good > 100, 'some were valid');
});

test('a server that talks nonsense cannot break the session or leave a token behind', async () => {
  const sim = await newSim(), r = dice(7), sizes = [55, 31, 99, 18, 16, 4];
  const texts = ['{"type":"welcome","token":"abc","tick_interval_ns":16666667,"input_delay":3}', '{"type":"error","code":"queue_full"}', '{', '[]', 'null', '{"type":"welcome"}', '123'];
  for (let g = 0; g < 1000; g++) {
    let t = 0, ws = null;
    class Socket { constructor() { ws = this; this.readyState = 1; } send() {} close() { this.readyState = 3; } }
    const storage = memoryStorage(), s = new Session({ sim, url: 'ws://x', store: tokenStore(storage), sample: () => ({ buttons: r(32), move: r(6) }), now: () => t, Socket });
    s.join('ossa_vane'); ws.onopen();
    ws.onmessage({ data: r(6) ? texts[0] : texts[r(7)] });
    for (let i = 0; i < 60; i++) {
      t += r(40);
      const b = Uint8Array.from({ length: sizes[r(6)] }, () => (r(3) ? 0 : r(5)));
      b[0] = 1; b[1] = { 55: 0x82, 31: 0x81, 99: 0x83, 18: 0x84, 16: 0x86, 4: 0x87 }[b.length];
      if (b.length === 55 && !b[14]) b[14] = 1;
      ws.onmessage({ data: r(30) ? b.buffer : texts[r(7)] });
      if (!r(40)) ws.onclose({ code: [1000, 1001, 1006, 4001, 4002][r(5)] });
      s.pump(t); s.view(t);
    }
    if (s.status === 'failed' || s.status === 'over') assert.equal(storage.size(), 0);
  }
});

test('the computer knows how far its moves reach', () => {
  ROSTER.forEach((n, c) => {
    for (const m of JSON.parse(readFileSync(`${WEB}data/${n}.json`)).moves) {
      assert.deepEqual(PACE[c][MOVE_IDS.indexOf(m.id)], [m.startup, m.startup + m.active, m.startup + m.active + m.recovery], `${n} ${m.id}`);
      if (m.cancel) assert.ok(FOLLOW[c][MOVE_IDS.indexOf(m.id)].every((k) => m.cancel.into.includes(MOVE_IDS[k])), `${n} ${m.id}: a chain the data does not allow`);
      else assert.equal(FOLLOW[c][MOVE_IDS.indexOf(m.id)], undefined);
      assert.equal(REACH[c][MOVE_IDS.indexOf(m.id)], Math.max(...m.frames.flatMap((f) => (f.hit ?? []).map((h) => h[0] + h[2]))), `${n} ${m.id}`);
    }
  });
});

test('higher levels win, and neither fighter is hopeless in the computer\'s hands', async () => {
  const sim = await newSim(), r = dice(5), random = () => r(1 << 20) / (1 << 20);
  const fight = (la, lb, chars, seed) => { const m = new LocalMatch({ sim, chars, seed: BigInt(seed), players: [createBot(la, random), createBot(lb, random)], now: () => 0 }); while (m.status !== 'over') m.tick(); return m.result.result; };
  for (const level of [0, 1, 2, 3]) {
    let ossa = 0;
    for (let i = 0; i < 60; i++) if (fight(level, level, [i & 1, 1 - (i & 1)], i) === (i & 1 ? 2 : 1)) ossa++;
    assert.ok(ossa >= 15 && ossa <= 48, `level ${level}: Vera won ${ossa} of 60`);
    if (level) { let up = 0; for (let i = 0; i < 40; i++) if (fight(level, level - 1, [i & 1, i & 1], i) === 1) up++; assert.ok(up >= 26, `level ${level} won ${up} of 40`); }
  }
});

test('no fighter is hopeless, or unbeatable, in the computer\'s hands', async () => {
  const sim = await newSim(), r = dice(8), random = () => r(1 << 20) / (1 << 20);
  for (const level of [0, 1, 2, 3]) {
    const won = ROSTER.map(() => 0), each = 24, all = each * (ROSTER.length - 1);
    ROSTER.forEach((_, a) => ROSTER.slice(0, a).forEach((_, b) => {
      for (let i = 0; i < each; i++) {
        const m = new LocalMatch({ sim, chars: i & 1 ? [a, b] : [b, a], seed: BigInt(i), players: [createBot(level, random), createBot(level, random)], now: () => 0 });
        while (m.status !== 'over') m.tick();
        if (m.result.result === (i & 1 ? 1 : 2)) won[a]++; else won[b]++;
      }
    }));
    won.forEach((n, c) => assert.ok(n > all * 0.33 && n < all * 0.67, `level ${level}: ${ROSTER[c]} won ${n} of ${all}`));
  }
});

test('menu keys: numpad Enter starts, throw goes back but is never escape', () => {
  const i = new Input();
  for (const k of ['NumpadEnter', 'KeyL', 'Escape', 'KeyU']) i.keyDown(k);
  assert.deepEqual(i.takeMenu(), ['start', 'back', 'escape', 'ok']);
});

test('the computer fights with its fists first', async () => {
  const sim = await newSim(), r = dice(11), random = () => r(1 << 20) / (1 << 20);
  for (const level of [0, 1, 2, 3]) {
    const all = ROSTER.map(() => 0), punches = ROSTER.map(() => 0);
    for (let i = 0; i < 60; i++) {
      const chars = [i % 4 * 2, i % 4 * 2 + 1], m = new LocalMatch({ sim, chars, seed: BigInt(i), players: [createBot(level, random), createBot(level, random)], now: () => 0 });
      for (let old = m.confirmed; m.status !== 'over'; old = m.confirmed) {
        m.tick();
        m.confirmed.p.forEach((p, side) => {
          const q = old.p[side], k = chars[side];
          if (p.action === ACT.MOVE && (q.action !== ACT.MOVE || q.move !== p.move || p.actionFrame < q.actionFrame)) { all[k]++; if (p.move === MOVE.LP || p.move === MOVE.HP) punches[k]++; }
        });
      }
    }
    all.forEach((n, k) => assert.ok(punches[k] / n > 0.42, `level ${level}, fighter ${k}: ${punches[k]} punches in ${n} attacks`));
  }
});

test('every key has a short name that can be drawn', () => {
  for (const k of ['KeyA', 'Digit7', 'Numpad5', 'NumpadAdd', 'BracketLeft', 'BracketRight', 'Backslash', 'Backquote', 'IntlBackslash', 'IntlRo', 'Equal', 'PageDown', 'Insert', 'ScrollLock', 'F10', 'Convert', 'KanaMode', 'Unidentified', '']) {
    const l = keyLabel(k);
    assert.ok(l.length > 0 && l.length <= 7 && [...l].every(hasGlyph), `${k}: ${l}`);
  }
});

test('one button pressed without thought beats the easy computer, not the hard ones', async () => {
  const sim = await newSim();
  let q = 5;
  const random = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648;
  // Walks at the rival and presses the moves in turn, 3 frames down and 6 up.
  const masher = (moves, n) => (s, i) => { n++; return { buttons: s.p[1 - i].x >= s.p[i].x ? BTN.RIGHT : BTN.LEFT, move: n % 9 < 3 ? moves[Math.floor(n / 9) % moves.length] : 0 }; };
  const wins = (level, char, moves) => {
    let won = 0;
    for (let i = 0; i < 12; i++) {
      const m = new LocalMatch({ sim, chars: [char, char ^ 1], seed: BigInt(i), players: [masher(moves, i), createBot(level, random)], now: () => 0 });
      while (m.status !== 'over') m.tick();
      if (m.result.result === 1) won++;
    }
    return won;
  };
  for (const char of ROSTER.keys()) {
    assert.ok(wins(0, char, [1, 2, 1, 3]) >= 9, 'easy is for beginners');
    for (const moves of [[1], [2], [3], [4], [5], [1, 2, 1, 3, 2, 5]]) {
      const won = wins(3, char, moves);
      assert.ok(won <= 3, `character ${char} with only ${moves} beats MASTER ${won} times in 12`);
    }
  }
});

// index.html asks for every file at once. A missing one would be found late, a stale one fetched in vain.
test('the page preloads exactly what it uses, and the small copy of the rules is up to date', async () => {
  const { readFileSync, existsSync } = await import('node:fs'), { posix } = await import('node:path'), { brotliDecompressSync } = await import('node:zlib');
  const web = new URL('../../', import.meta.url), text = (f) => readFileSync(new URL(f, web), 'utf8'), used = new Set();
  const walk = (f) => {
    if (used.has(f)) return;
    used.add(f);
    for (const [, to] of text(f).matchAll(/^(?:import|export)[^;]*?from '(\.[^']+)'/gm)) walk(posix.join(posix.dirname(f), to));
  };
  walk('js/main.js');
  used.delete('js/main.js');
  const page = text('index.html'), listed = (kind) => [...page.matchAll(new RegExp(`<link rel="${kind}"[^>]*href="([^"]+)"`, 'g'))].map((m) => m[1]).sort();
  assert.deepEqual(listed('modulepreload'), [...used].sort());
  assert.deepEqual(listed('preload'), ['sim.wasm', 'data/rules.json', ...ROSTER.map((id) => `data/${id}.json`)].sort());
  if (existsSync(new URL('sim.wasm.br', web))) assert.ok(brotliDecompressSync(readFileSync(new URL('sim.wasm.br', web))).equals(readFileSync(new URL('sim.wasm', web))), 'run web/build.sh');
});
