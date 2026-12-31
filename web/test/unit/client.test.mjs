import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { WEB, newSim } from '../helpers.mjs';
import { Video, W } from '../../js/gfx.js';
import { big, loadPalettes, namesOf, wrap } from '../../js/ui.js';
import { hasGlyph } from '../../js/font.js';
import { poseFor, poseNames, sprite, FIGHTERS } from '../../js/anim.js';
import { ACT, MOVE_IDS, PHASE, ROSTER } from '../../js/sim.js';
import { Figure } from '../../js/loose.js';
import { ZOOM } from '../../js/art/rig.js';
import { portrait, thumb } from '../../js/art/portraits.js';
import { PROFILES, quote, talk } from '../../js/profiles.js';
import { light } from '../../js/art/hours.js';
import { STAGES, stage } from '../../js/art/stages.js';
import { STAGE_BASE } from '../../js/art/paint.js';
import { FightView } from '../../js/fight.js';
import { LocalMatch } from '../../js/local.js';
import { createBot } from '../../js/bot.js';
import * as screens from '../../js/screens.js';
import { serverURL } from '../../js/main.js';
import { Input, PRESETS } from '../../js/input.js';
import { cleanName, cleanRoom, invitation, invitedTo, newRoom, validName } from '../../js/proto.js';
import { directions, layout } from '../../js/touch.js';
import { Coach } from '../../js/coach.js';

const json = (n) => JSON.parse(readFileSync(`${WEB}data/${n}.json`));
const data = { rules: json('rules'), characters: ROSTER.map(json) };
const served = [...readdirSync(WEB, { recursive: true })].map(String).filter((f) => /\.(js|html|css|svg)$/.test(f) && !/^(test|\.build)/.test(f));
const seeded = (r) => () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;

// A sprite is one picture, or several with hair and cloth hung in between. edges is the frame around the pictures.
const pictures = (s) => (s.parts ? s.parts.filter((p) => p.img).map((p) => p.img) : [s]);
const edges = (s) => { const all = pictures(s); return { left: Math.max(...all.map((p) => p.ox)), right: Math.max(...all.map((p) => p.w - p.ox)), top: Math.max(...all.map((p) => p.oy)), under: Math.max(...all.map((p) => p.h - p.oy)) }; };

test('every pose bakes, and uses only its fighter\'s colours', () => {
  for (const [c, f] of FIGHTERS.entries()) for (const n of poseNames(c)) {
    const s = sprite(c, n), all = pictures(s), e = edges(s);
    assert.ok(all.some((p) => p.w > 10 && p.h > 10), `${c} ${n}`);
    for (const p of all) assert.ok(p.px.some((q) => q) && p.px.every((q) => q < f.PALETTES[0].length), `${c} ${n}: empty, or a colour out of range`);
    assert.ok(e.left + e.right < 180 && e.top + e.under < 170, `${c} ${n}: ${JSON.stringify(e)}`);
    for (const p of s.parts ?? []) assert.ok(p.img || f.LOOSE[p.id], `${c} ${n}: nothing known of ${p.id}`);
  }
  for (const c of FIGHTERS.keys()) {
    for (const m of ['set', 'fury', 'win', 'lose']) assert.ok(portrait(c, m).px.every((p) => p < 32));
    const [still, moved, blink] = [portrait(c), portrait(c, 'set', 3), portrait(c, 'set', 0, true)], changed = (a, b) => a.px.reduce((n, p, i) => n + (p !== b.px[i]), 0);
    assert.ok(changed(still, moved) > 40, `${c}: the hair moves`); assert.ok(changed(still, blink) > 20 && changed(still, blink) < 700, `${c}: only the eyes blink`);
  }
});

test('hair and cloth hang still when nothing moves, follow a fighter, and never fly apart', () => {
  const v = new Video(), { px } = v;
  for (const [c, f] of FIGHTERS.entries()) {
    const names = poseNames(c), rnd = seeded(c + 3), dolls = [new Figure(c, f), new Figure(c, f)];
    for (let t = 0, x = 0, n = 'stance'; t < 900; t++) {
      if (t % 6 === 0) n = names[Math.floor(rnd() * names.length)];
      x += t % 200 === 199 ? 300 : Math.round((rnd() - 0.5) * 12); // now and then somewhere else at once
      dolls.forEach((d, k) => d.show(v, sprite(c, n), 192, 200, 0, { world: x, up: Math.max(0, Math.sin(t / 20)) * 60, wind: 0.3, flip: (t >> 6) % 2 === 1, still: k === 0 && t % 9 === 0 }));
      for (const d of dolls) for (const part of Object.values(d.loose.chains)) for (const q of part) if (q) for (let i = 0; i < q.x.length; i++) assert.ok(Number.isFinite(q.x[i] + q.y[i]) && Math.hypot(q.x[i] - q.x[0], q.y[i] - q.y[0]) < 90, `${c} ${n} at ${t}`);
    }
    const calm = new Figure(c, f), draw = () => { px.fill(0); calm.show(v, sprite(c, 'stance'), 192, 200, 0, {}); return px.slice(); };
    for (let i = 0; i < 300; i++) draw();
    const a = draw(), b = draw(); assert.ok(a.reduce((n, p, i) => n + (p !== b[i]), 0) < 12, `${c}: never comes to rest`);
    px.fill(0); calm.show(v, sprite(c, 'stance'), 192, 200, 0, { still: true, world: 192 }); const held = px.slice();
    px.fill(0); calm.show(v, sprite(c, 'stance'), 192, 200, 0, { still: true, world: 192 }); assert.deepEqual(px, held);
  }
});

test('the two names in a match always differ, and fit', () => {
  assert.equal(new Set(data.characters.map((c) => c.name)).size, ROSTER.length);
  assert.deepEqual(namesOf(data.characters, [0, 1]), ['Vera Cross', 'Magnus Hale'], 'the names of the data, as they are');
  for (const chars of ROSTER.flatMap((_, a) => ROSTER.map((_, b) => [a, b]))) {
    const [a, b] = namesOf(data.characters, chars);
    assert.notEqual(a, b);
    for (const n of [a, b]) {
      assert.ok(big(n, 32).w <= W, `${n}: ${big(n, 32).w} wide when it wins`);
      const card = big(n, chars[0] === chars[1] ? 14 : 17, { depth: 2 }).w;
      assert.ok(card <= 176, `${n}: ${card} wide on its half of the versus card`);
      assert.ok(n.length * 8 <= 115, `${n}: runs into the lamps of the rounds won`);
    }
  }
});

test('every attack is drawn exactly as far as it reaches, on the ground and in the air', () => {
  data.characters.forEach((d, c) => {
    const moves = Object.fromEntries(d.moves.map((m) => [MOVE_IDS.indexOf(m.id), m]));
    for (const m of d.moves) for (const air of m.air_usable ? [false, true] : [false]) {
      const p = { x: 0, y: air ? 9000 : 0, vy: 0, char: c, action: ACT.MOVE, move: MOVE_IDS.indexOf(m.id), actionFrame: m.startup, facing: 1, contact: 0 };
      const { name } = poseFor({ phase: PHASE.FIGHT, round: 2, p: [p, p] }, 0, moves, { age: 0 }, 0), { right } = edges(sprite(c, name));
      const reach = ZOOM * Math.max(...m.frames.flatMap((f) => (f.hit ?? []).map((h) => h[0] + h[2])));
      assert.ok(Math.abs(right - reach) <= 3 * ZOOM, `${d.id} ${m.id}: data ${reach}, drawn ${right}`);
    }
  });
});

test('fighters differ in height, but a fighting stance is as tall as where it can be hit', () => {
  const tall = data.characters.map((d, c) => {
    const top = edges(sprite(c, 'stance')).top / ZOOM, [[, , , hurt]] = d.stand_hurt;
    assert.ok(Math.abs(top - hurt) <= 14, // heads are drawn a little larger than life
      `${d.id}: drawn ${top}, hit up to ${hurt}`);
    return edges(sprite(c, 'win0')).top;
  });
  assert.ok(new Set(tall).size >= 5 && Math.max(...tall) - Math.min(...tall) >= 10, `${tall}`);
});

test('every fighter has a profile, a small head that fits its window, and a face of their own in a fight', () => {
  assert.equal(PROFILES.length, ROSTER.length);
  for (const p of PROFILES) { assert.ok(p.age >= 18 && p.cm > 140 && p.kg > 40); for (const k of ['fights', 'nature', 'loves', 'hates', 'says', 'pick', 'wants', 'secret']) assert.match(p[k], /^[A-Z][A-Z ,.'?-]+$/); assert.match(p.tie[1], /^[A-Z][A-Z ,.'-]+$/); assert.ok(ROSTER[p.tie[0]]); }
  for (const k of ['cm', 'kg', 'age']) assert.equal(new Set(PROFILES.map((p) => p[k])).size, ROSTER.length);
  ROSTER.forEach((_, c) => { for (const m of ['set', 'win']) { const t = thumb(c, m); assert.equal(t.px.length, 56 * 40); assert.ok(t.px.filter((p) => p > 1 && p < 8).length > 150, `${c}: a face is in the window`); } });
});

test('every pair has something to say to each other, and it fits', () => {
  const all = new Set();
  ROSTER.forEach((_, a) => ROSTER.forEach((_, b) => {
    const [first, ...words] = talk(a, b);
    assert.ok(first === 0 || first === 1); assert.equal(words.length, 2);
    for (const w of words) { assert.ok(wrap(w, 22).length <= 2, w); for (const ch of w) assert.ok(ch === ' ' || hasGlyph(ch), w); }
    if (a !== b) { const [other, ...same] = talk(b, a); assert.deepEqual(same, words); assert.equal(other, 1 - first, 'the same one speaks first, on either side'); all.add(words[0]); }
    for (const n of [0, 1, 2]) { const q = quote(a, [b], n); assert.ok(wrap(q, 44).length <= 2, q); for (const ch of q) assert.ok(ch === ' ' || hasGlyph(ch), q); }
  }));
  assert.equal(all.size, (ROSTER.length * (ROSTER.length - 1)) / 2);
  for (const p of PROFILES) { // the pages of the profile end above the moods, the words at the bottom above the keys
    const deep = (parts, gap) => parts.reduce((y, w) => y + 10 + wrap(w, 22).length * 9 + gap, 40);
    assert.ok(deep([p.fights, p.nature, p.loves, p.hates], 4) <= 168 && deep([p.wants, p.secret, p.tie[1]], 5) <= 168, p.says);
    for (const w of [p.says, p.pick]) assert.ok(wrap(w, 40).length <= 2, w);
  }
});

test('every place fills the picture with its own colours, from wall to wall', () => {
  assert.equal(STAGES, ROSTER.length, 'one home for each');
  assert.equal(new Set(Array.from({ length: STAGES }, (_, i) => stage(i).name)).size, STAGES);
  const v = new Video();
  for (let i = 0; i < STAGES; i++) {
    const s = stage(i);
    assert.ok(s.colors.length <= 256 && s.crowdPalette.length === 32, `${s.name}: ${s.colors.length} colours`);
    for (const cam of [0, 20, 228, 436, 456]) for (const t of [0, 61, 1234]) {
      v.clear(5); light(v, s, t, t / 700); s.draw(v, cam, t, t === 61); s.near(v, cam, t);
      const holes = v.px.reduce((n, p) => n + (p < STAGE_BASE ? p < 160 || p >= 192 : p >= STAGE_BASE + s.colors.length), 0);
      assert.equal(holes, 0, `${s.name}: ${holes} unpainted points at ${cam}, ${t}`);
    }
    // The palette of the first round is the painted one, and every later one differs.
    const at = (h) => { light(v, s, 0, h); return v.pal.slice(STAGE_BASE, STAGE_BASE + s.colors.length).join(); };
    assert.equal(new Set([at(0), at(1), at(2)]).size, 3, s.name); assert.equal(at(3), at(0));
    assert.ok(s.wind >= 0 && s.lamps.every((c) => c >= STAGE_BASE));
  }
});

test('whole bot matches draw without error in all pairings', async () => {
  const sim = await newSim(), v = new Video(); loadPalettes(v);
  for (const [n, chars] of [[0, 1], [1, 0], [2, 3], [4, 5], [3, 3], [5, 2], [0, 4, 2], [1, 1, 1, 1], [5, 3, 4, 2]].entries()) {
    let now = 0; const rnd = seeded(n + 5), heard = new Set();
    const m = new LocalMatch({ sim, chars, seed: BigInt(n), players: chars.map((_, k) => createBot(k ? 3 : n % 4, rnd)), now: () => now });
    const f = new FightView({ match: m, data, audio: { effect: (e) => heard.add(e) }, options: { flash: n % 2 === 0 }, mode: 'practice', cards: chars.map((c) => [portrait(c), portrait(c, 'fury')]) });
    f.loadPalette(v); f.boxes = n === 1;
    for (let t = 0; m.status !== 'over'; t++) {
      assert.ok(t < 60 * 300, 'match ends');
      now += 1000 / 60; f.update(m.view(now));
      if (t % 9 === 0) f.draw(v);
      const seen = m.view(now)?.p.slice(0, chars.length > 2 ? 4 : 1).filter((p, i) => !i || p.health > 0).map((p) => (p.x / 256) * ZOOM - f.cam);
      if (f.cam !== null) assert.ok(seen[0] > 13 && seen[0] < W - 13 && seen.every((x) => x > -22 && x < W + 22), `own fighter, and in a brawl everybody still in it, on screen: ${seen}`);
    }
    assert.ok(m.result.result >= 1 && m.result.result < 1 << chars.length);
    for (const e of ['bell', 'ko', 'hit']) assert.ok(heard.has(e) || e !== 'bell', e);
  }
});

test('every screen draws, and all its text exists in the font and fits', async () => {
  const sim = await newSim(), v = new Video(); loadPalettes(v);
  const input = { keys: PRESETS.B, sample: () => ({ buttons: 0, move: 0 }), clearPresses() {}, down: new Set() };
  const audio = { play() {}, stop() {}, effect() {}, load: async () => {} };
  const app = { sim, data, input, audio, options: { look: 0, music: 7, sound: 8, level: 1, preset: 'B', flash: true, keys: PRESETS.B }, attract: 0, go() {}, booted() {}, connect: () => ({ status: 'queued', leave() {} }) };
  const info = { result: 1, slot: 0, chars: [0, 1], seed: 3n, wins: [2, 1] };
  // The room as its host and as a guest, with one to four players, while others fight, and as it fills up.
  const crowd = [{ char: 2, name: 'MMMMMMMMMMMM' }, { char: 4, name: '' }, { char: 4, name: '' }, { char: 3, name: 'WWWWWWWWWWWW' }];
  const lobbies = [0, 1, 2, 3].flatMap((k) => [0, k].map((you) => ({ members: crowd.slice(0, k + 1), you, starting: you > 1, seconds: k === 3 ? 5 : 0, fighting: k ? 0 : 3 })))
    .map((lobby, k) => new screens.Lobby({ ...app, room: 'WWWW', options: { ...app.options, name: 'MMMMMMMMMMMM' }, input: { ...input, device: k % 2 ? 'touch' : 'keys' } }, 0, { status: 'queued', lobby }));
  const brawls = [{ result: 1, slot: 0, chars: [0, 1, 0], wins: [2, 1, 1] }, { result: 4, slot: 1, chars: [1, 1, 1, 1], wins: [1, 1, 2, 0] }, { result: 9, slot: 3, chars: [5, 4, 3, 2], wins: [1, 1, 1, 1] }];
  const all = [new screens.Boot(app), new screens.Title(app), new screens.Menu(app), new screens.NameEntry(app), new screens.Friend(app), new screens.CodeEntry(app), new screens.Select(app, 'online'), new screens.Select(app, 'practice'), new screens.Queue(app, 1), ...lobbies, new screens.Warmup({ ...app, options: { ...app.options, taught: false } }, { status: 'queued' }, 0, 0), new screens.Versus(app, [1, 0]),
    new screens.Demo(app), ...ROSTER.map((_, c) => new screens.Profile(app, c)), new screens.Profile(app, 0, true), new screens.Letter(app), new screens.HowTo(app), new screens.HowTo(app, true), new screens.Options(app), new screens.Message(app, 'gone'), new screens.Message(app, 'whatever'),
    ...[0, 1, 2].flatMap((n) => ['online', 'practice'].map((mode) => new screens.Result(app, { ...info, mode, names: ['MMMMMMMMMMMM', ''], result: n + 1, seed: BigInt(n) }))),
    ...ROSTER.flatMap((_, c) => [0, 1, 2].map((n) => new screens.Result(app, { ...info, mode: 'online', chars: [c, c], seed: BigInt(n) }))),
    ...brawls.map((b) => new screens.Result(app, { ...b, mode: 'online', names: ['MMMMMMMMMMMM', '', 'WWWWWWWWWWWW', ''], seed: 1n }))];
  for (const s of all) { s.t = 0; s.enter?.(v); for (; s.t < 900; s.t++) { s.update?.(s.t * 17); if (s.t % 45 === 0) s.draw(v, s.t); } }
  const how = new screens.HowTo(app); how.enter(v); for (how.page = 1; how.page < 4; how.page++) how.draw(v, 5);
  for (const c of data.characters) { assert.ok(big(c.name.toUpperCase(), 17, { depth: 2 }).w <= 190, `${c.name} beside the panel`); assert.ok(wrap(c.blurb, 46).length <= 2, `${c.name}: two lines`); }
  for (const c of data.characters) for (const line of wrap(c.blurb, 46)) { assert.ok(line.length <= 46); for (const ch of line.toUpperCase()) assert.ok(ch === ' ' || hasGlyph(ch), ch); }
  const text = readFileSync(`${WEB}js/screens.js`, 'utf8') + readFileSync(`${WEB}js/fight.js`, 'utf8');
  for (const [, s] of text.matchAll(/'([A-Z][A-Z0-9 ,.:'?!()\-/\\>]{5,})'/g)) for (const ch of s.replaceAll('\\', '')) assert.ok(ch === ' ' || hasGlyph(ch), `${ch} in ${s}`);
});

test('the title screen left alone starts one demo, with the fighters it names', async () => {
  const sim = await newSim(), v = new Video(); loadPalettes(v);
  const app = { sim, data, attract: 0, next: null, input: { keys: PRESETS.B, sample: () => ({ buttons: 0, move: 0 }) }, audio: { play() {}, effect() {} }, options: { flash: true }, go(s) { this.next ??= s; } };
  const kinds = [];
  for (let k = 0; k < 12; k++) {
    const title = new screens.Title(app); app.next = null; title.enter(v);
    for (title.t = 60 * 14 - 2; title.t < 60 * 14 + 10; title.t++) title.update();
    const s = app.next; kinds.push(s.constructor.name);
    if (s.match) assert.deepEqual(s.match.confirmed.p.map((p) => p.char), [...s.match.chars]);
  }
  assert.deepEqual(kinds, Array.from({ length: 12 }, (_, k) => ['Letter', 'Demo', 'Profile', 'HowTo'][k % 4]));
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
  for (const [page, ws] of [['https://game.test/', 'wss://game.test/ws'], ['http://localhost:3000/', 'ws://localhost:3000/ws'], ['http://localhost:8080/', 'ws://localhost:8080/ws']]) assert.equal(at(page), ws); // the server the page came from
  assert.equal(at('https://game.test/?server=ws://evil.test/ws'), 'wss://game.test/ws');
  assert.equal(at('http://localhost:8000/?server=ws://evil.test/ws'), 'ws://localhost:8000/ws');
  assert.equal(at('http://localhost:8000/?server=wss://localhost.evil.test/ws'), 'ws://localhost:8000/ws');
  assert.equal(at('http://localhost:8000/?server=ws://127.0.0.1:9/ws'), 'ws://127.0.0.1:9/ws');
  assert.equal(serverURL(new URL('https://game.test/'), 'wss://play.example.com/ws'), 'wss://play.example.com/ws');
});

test('a name is typed or picked, cleaned, kept and shown', () => {
  const input = new Input(PRESETS.B), went = [];
  const app = { options: { name: '' }, input, audio: { play() {}, effect() {} }, applyOptions() {}, go(s) { went.push(s.constructor.name); this.next = s; } };
  const open = () => { app.next = null; const s = new screens.NameEntry(app); s.enter(); return s; };
  const step = (s) => { for (const k of input.takeMenu()) s.menu(k === 'escape' ? 'back' : k); };
  const type = (s, str) => { for (const ch of str) input.keyDown('KeyA', false, ch); step(s); };
  let s = open();
  type(s, '  Zo\u00eb  <de>\u{1F600} la Cruz!'); assert.equal(s.name, 'ZOE DE LA CR');
  input.keyDown('Backspace', true, 'Backspace'); input.keyDown('Backspace', false, 'Backspace'); assert.equal(s.name, 'ZOE DE LA ');
  assert.equal(input.held.size, 0, 'letters do not fight');
  input.keyDown('Enter', false, 'Enter'); step(s);
  assert.deepEqual([app.options.name, went.pop()], ['ZOE DE LA', 'Select']);
  s.leave(); assert.equal(input.typing, null);

  app.options.name = ''; s = open(); // a gamepad: the first press shows the cursor
  for (const k of ['ok', 'ok', 'right', 'ok', 'down', 'down', 'ok', 'down', 'ok', 'up', 'ok', 'down', 'right', 'ok', 'right']) s.menu(k);
  assert.equal(s.name, 'AB1 '); s.menu('ok'); assert.deepEqual([app.options.name, went.pop()], ['AB1', 'Select']);
  s = open(); s.menu('back'); assert.equal(went.pop(), 'Menu'); assert.equal(app.options.name, 'AB1');
  for (const [raw, want] of [["  o'neil  jr. ", "O'NEIL JR."], ['\u202e', ''], [null, 'NULL'], ['A'.repeat(500), 'A'.repeat(12)], ['ABCDEFGHIJK L', 'ABCDEFGHIJK']]) { assert.equal(cleanName(raw), want); assert.ok(validName(cleanName(raw))); }
  assert.deepEqual(namesOf(data.characters, [0, 0], ['ANA', '']), ['ANA', `${data.characters[0].name} 2`]);
});

test('touch controls fit every screen, apart from each other and from the picture', () => {
  for (const [w, h, pad] of [[390, 844, [47, 0, 34, 0]], [844, 390, [0, 47, 21, 47]], [360, 640], [640, 360], [320, 568], [568, 320], [667, 375], [932, 430, [0, 59, 21, 59]], [768, 1024], [1024, 768], [1366, 1024], [820, 1180], [600, 600]]) {
    const { screen: s, stick, buttons } = layout(w, h, pad, true), all = [...buttons, { id: 'stick', ...stick }], where = `${w}x${h}`;
    assert.ok(Math.abs(s.w / s.h - 4 / 3) < 0.01 && s.w >= Math.min(w, h) * 0.6, `${where}: picture ${s.w}x${s.h}`);
    for (const b of all) {
      assert.ok(b.x - b.r >= 0 && b.x + b.r <= w && b.y - b.r >= 0 && b.y + b.r <= h, `${where}: ${b.id} off the screen`);
      assert.ok(b.r >= 20, `${where}: ${b.id} is too small for a thumb: ${b.r}`);
      const dx = Math.max(s.x - b.x, 0, b.x - s.x - s.w), dy = Math.max(s.y - b.y, 0, b.y - s.y - s.h);
      assert.ok(Math.hypot(dx, dy) >= b.r - 1, `${where}: ${b.id} covers the picture`);
      for (const c of all) if (b !== c) assert.ok(Math.hypot(b.x - c.x, b.y - c.y) >= b.r + c.r, `${where}: ${b.id} touches ${c.id}`);
    }
  }
  const plain = layout(1920, 1080);
  assert.deepEqual([plain.screen, plain.buttons.length], [{ x: 240, y: 0, w: 1440, h: 1080 }, 0]);
  assert.deepEqual([[0, 0], [9, 0], [-9, 1], [0, -9], [7, -7], [-7, 7], [1, 1]].map(([x, y]) => directions(x, y, 10).join('+')), ['', 'right', 'left', 'up', 'right+up', 'left+down', '']);
});

test('room codes and invitations', () => {
  for (let i = 0; i < 200; i++) { const r = newRoom(); assert.equal(cleanRoom(r), r); assert.equal(r.length, 4); }
  assert.equal(cleanRoom(' b-c d3xx'), 'BCD3'); assert.equal(cleanRoom('5c28'), 'SCZB');
  const link = invitation(new URL('https://game.localhost/play/?a=1#old'), 'BCDF');
  assert.equal(link, 'https://game.localhost/play/?a=1#room=BCDF');
  assert.equal(invitedTo(new URL(link).hash), 'BCDF');
  for (const bad of ['', '#', '#room=', '#room=BCD', '#room=BCDFG', '#room=AEIO', '#room=<b>x', '#other=BCDF']) assert.equal(invitedTo(bad), '');
});

test('the coach waits for each move, praises it, and gives up on what is not tried', () => {
  const c = new Coach(), p = { action: ACT.IDLE, move: 0, y: 0 };
  assert.equal(c.asks, 'right');
  p.action = ACT.WALK; c.update(p); assert.equal(c.asks, null); p.action = ACT.IDLE;
  for (let i = 0; i < 40; i++) c.update(p);
  assert.equal(c.asks, 'lp');
  let ended = 0, n = 0;
  while (c.busy) { ended += c.update(p); n++; }
  assert.ok(ended === 1 && n < 60 * 40 && c.learnt === 1);
  assert.equal(c.update(p), false);
});
