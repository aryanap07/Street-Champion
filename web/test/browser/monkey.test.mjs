// A monkey at the controls: the whole program, driven far faster than real time with random keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { WEB } from '../helpers.mjs';

const { chromium } = createRequire('/')('playwright');

for (const seed of [1, 2, 3]) test(`random play, seed ${seed}`, { timeout: 120000 }, async (t) => {
  const files = spawn('node', [`${WEB}serve.mjs`, '0']), page = String(await new Promise((r) => { files.stdout.once('data', r); })).trim();
  const browser = await chromium.launch();
  t.after(async () => { await browser.close(); files.kill(); });
  const p = await browser.newPage({ viewport: { width: 384, height: 288 } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.stack));
  await p.addInitScript(() => { const real = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { if (!window.monkey) real(f); return 0; }; });
  await p.goto(`${page}?server=ws://127.0.0.1:9/ws`); // no server there: online ends in a message
  await p.waitForFunction(() => window.game?.screen.constructor.name === 'Title', null, { timeout: 30000 });
  const seen = await p.evaluate(async (s) => {
    window.monkey = true;
    await new Promise((r) => { setTimeout(r, 100); });
    const g = window.game, { video: v, input } = g, r = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); };
    const codes = ['Enter', 'Escape', 'Backspace', 'NumpadEnter', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyU', 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyX', 'KeyC', 'KeyM', 'KeyQ', 'Digit5', 'ShiftLeft', 'Tab'];
    const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    const visits = {}, off = {}; let now = performance.now(), last = null, dwell = 0, longest = {}, bad = 0;
    const plot = v.plot.bind(v); v.plot = (x, y, c) => { if (x < 0 || x >= 384 || y < 0 || y >= 224) { const n = g.screen.constructor.name; off[n] = (off[n] ?? 0) + 1; } plot(x, y, c); };
    for (let i = 0; i < 90000; i++) {
      now += 1000 / 60;
      const calm = i % 9000 > 6000; // now and then nobody touches anything
      if (!calm && r(6) === 0) { const code = codes[r(codes.length)]; window.dispatchEvent(new KeyboardEvent('keydown', { code })); if (r(3)) window.dispatchEvent(new KeyboardEvent('keyup', { code })); }
      if (!calm && r(20) === 0) for (const c of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      if (!calm && r(12) === 0) pad.buttons[r(17)].pressed = r(2) === 0; else if (calm) for (const b of pad.buttons) b.pressed = false;
      if (!calm && r(25) === 0) g.tap(r(384), r(224));
      if (!calm && r(40) === 0) { input.use('touch'); input.touch(new Set(['left', 'right', 'up', 'down', 'lp', 'hk', 'throw', 'block'].filter(() => r(4) === 0))); } else if (calm) input.touch(new Set());
      if (r(5000) === 0) window.dispatchEvent(new Event('blur'));
      input.pollPads([pad]);
      g.session?.pump(now);
      g.tick(now);
      const n = g.screen.constructor.name;
      if (g.screen !== last) { visits[n] = (visits[n] ?? 0) + 1; last = g.screen; dwell = 0; } else longest[n] = Math.max(longest[n] ?? 0, ++dwell);
      if (i % 7 === 0) { g.draw(); if (i % 70 === 0 && v.px.some((c) => c >= 1024)) bad++; }
      if (i % 300 === 0) await new Promise((q) => { setTimeout(q, 0); });
    }
    return { visits, longest, off, bad, song: g.audio.wanted };
  }, seed);
  t.diagnostic(JSON.stringify(seen));
  assert.deepEqual(errors, []);
  assert.equal(seen.bad, 0, 'colours outside the palette');
  for (const n of ['Title', 'Menu', 'Friend', 'CodeEntry', 'NameEntry', 'Select', 'Profile', 'Versus', 'Fight', 'Options', 'HowTo', 'Message', 'Queue']) assert.ok(seen.visits[n], `never saw ${n}`);
  // Scenery may cross the edge; on screens without any, only text could.
  const scenic = ['Title', 'Letter', 'Menu', 'Select', 'Profile', 'Friend', 'Options', 'Fight', 'Warmup', 'Demo'];
  assert.deepEqual(Object.keys(seen.off).filter((n) => !scenic.includes(n)), [], 'text off the screen');
});
