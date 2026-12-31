// Shared by the tests. Node only; nothing here is served to players.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { loadSim } from '../js/sim.js';

export const WEB = fileURLToPath(new URL('..', import.meta.url));
export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const fixture = (name) => JSON.parse(readFileSync(`${WEB}test/fixtures/${name}`, 'utf8'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function newSim() {
  if (!globalThis.Go) (0, eval)(readFileSync(`${WEB}wasm_exec.js`, 'utf8'));
  return loadSim(readFileSync(`${WEB}sim.wasm`));
}

const M64 = (1n << 64n) - 1n;
export function mix(z) {
  z = (z + 0x9e3779b97f4a7c15n) & M64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & M64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & M64;
  return z ^ (z >> 31n);
}

// script is random() of cmd/webtools.
export function script(frame, salt, players = 2) {
  const out = [];
  for (let i = 0; i < players; i++) {
    const v = mix((BigInt(Math.floor(frame / 7)) * 4n + BigInt(i) + (BigInt(salt) << 32n)) & M64);
    out.push({
      buttons: v % 4n < 2n ? (i % 2 ? 1 : 2) : Number((v >> 8n) & 31n),
      move: frame % 7 < 4 ? Number((v >> 16n) % 6n) : 0,
    });
  }
  if (salt === 99) {
    out[0] = { buttons: 16 | (Math.floor(frame / 40) % 2) * 8, move: 0 };
    if (Math.floor(frame / 300) % 2 === 1) {
      const move = (Math.floor(frame / 6) % 2) * 5;
      out[0] = { buttons: 2, move };
      out[1] = { buttons: 1, move };
    }
  }
  const e = { forfeit: 0 };
  out.forEach((o, i) => { e[`b${i}`] = o.buttons; e[`m${i}`] = o.move; });
  return e;
}

export async function freePort() {
  return new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
}

// startServer runs the real, unmodified server binary (built by web/build.sh).
export async function startServer(env = {}) {
  const program = process.env.SC_SERVER ?? `${WEB}.build/server`;
  if (!existsSync(program)) { console.error('there is no server to test yet: run web/build.sh first'); process.exit(1); }
  const port = await freePort(), admin = await freePort();
  const child = spawn(program, [], {
    env: { ...process.env, DUEL_ADDR: `127.0.0.1:${port}`, DUEL_ADMIN_ADDR: `127.0.0.1:${admin}`, DUEL_ALLOW_NO_ORIGIN: 'true', ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let log = '';
  child.stdout.on('data', (b) => { log += b; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`http://127.0.0.1:${admin}/healthz`)).ok) break; } catch { if (i > 100) throw new Error(`server did not start:\n${log}`); }
    await sleep(50);
  }
  return {
    port, url: `ws://127.0.0.1:${port}/ws`, log: () => log,
    async metrics() {
      const text = await (await fetch(`http://127.0.0.1:${admin}/metrics`)).text(), out = {};
      for (const line of text.split('\n')) { const m = /^([a-z_]+(?:\{[^}]*\})?) ([\d.e+-]+)$/i.exec(line); if (m) out[m[1]] = Number(m[2]); }
      return out;
    },
    stop() { child.kill('SIGTERM'); return new Promise((r) => { child.once('exit', r); }); },
  };
}

// startProxy forwards TCP with a delay each way; cut() breaks every connection.
export async function startProxy(target, { delay = 0, jitter = 0 } = {}) {
  const pairs = new Set();
  const pipe = (from, to) => {
    let free = 0;
    const line = []; // TCP keeps the order, which timers alone do not: each sends the oldest piece
    from.on('data', (b) => {
      const at = Math.max(free, Date.now() + delay + Math.random() * jitter);
      free = at;
      line.push(b);
      setTimeout(() => { const next = line.shift(); if (!to.destroyed) to.write(next); }, at - Date.now());
    });
    from.on('close', () => to.destroy());
    from.on('error', () => to.destroy());
  };
  const server = net.createServer((a) => {
    const b = net.connect(target, '127.0.0.1');
    a.setNoDelay(); b.setNoDelay();
    pipe(a, b); pipe(b, a);
    pairs.add(a); a.on('close', () => pairs.delete(a));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    port: server.address().port, url: `ws://127.0.0.1:${server.address().port}/ws`,
    cut() { for (const a of pairs) a.destroy(); },
    stop() { this.cut(); server.close(); },
  };
}

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size };
}
export const createRequireHere = createRequire(import.meta.url);
