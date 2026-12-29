// Plays on this machine: starts the game server and the page, then opens the browser.
// Usage: node play.mjs [--no-open]. Needs Node only; if no ready-made server fits this computer it
// is built with Go, and without either, practice against the computer still works.
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('.', import.meta.url)), exe = process.platform === 'win32' ? '.exe' : '';
const children = [];
const stop = (code = 0) => { for (const c of children) c.kill(); process.exit(code); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop());

// free returns the port if nobody uses it, else one that is free.
const free = (port) => new Promise((done) => {
  const s = createServer();
  s.once('error', () => done(free(0)));
  s.listen(port, '127.0.0.1', () => { const { port: got } = s.address(); s.close(() => done(got)); });
});

// start runs a server and tells whether it answers. A program that this computer refuses to run
// counts as one that does not.
async function start(program) {
  if (!exe) try { chmodSync(program, 0o755); } catch { /* perhaps it is executable already */ }
  let child, dead = false;
  try {
    child = spawn(program, [], {
      env: { ...process.env, DUEL_ADDR: `127.0.0.1:${game}`, DUEL_ADMIN_ADDR: `127.0.0.1:${admin}`, DUEL_ALLOWED_ORIGINS: `http://localhost:${page},http://127.0.0.1:${page}`, DUEL_LOG_LEVEL: 'warn' },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
  } catch { return false; }
  child.on('error', () => { dead = true; });
  child.on('exit', () => { dead = true; });
  children.push(child);
  for (let i = 0; i < 100 && !dead; i++) {
    try { if ((await fetch(`http://127.0.0.1:${game}/healthz`)).ok) return true; } catch { /* not yet */ }
    await new Promise((r) => { setTimeout(r, 100); });
  }
  child.kill();
  return false;
}

const page = await free(8000), game = await free(8080), admin = await free(9090), built = `${web}.build/server${exe}`;
let online = false;
for (const program of [built, `${web}bin/server-${process.platform}-${process.arch}${exe}`]) if (!online && existsSync(program)) online = await start(program);
if (!online) {
  console.log('No ready-made server runs on this computer; building one with Go ...');
  if (spawnSync('go', ['build', '-o', built, './cmd/server'], { cwd: `${web}..`, stdio: 'inherit' }).status === 0) online = await start(built);
}

const files = spawn(process.execPath, [`${web}serve.mjs`, String(page)], { stdio: ['ignore', 'pipe', 'inherit'] });
children.push(files);
files.on('exit', () => { console.error('The page could not be served.'); stop(1); });
await new Promise((r) => { files.stdout.once('data', r); });

const url = `http://localhost:${page}/${game === 8080 ? '' : `?server=ws://localhost:${game}/ws`}`;
console.log(`\n  Street Champion:  ${url}\n`);
console.log(online ? '  VERSUS: open the address in two windows.  PRACTICE: against the computer.' : '  The game server is not running, so only PRACTICE works. Install Go for VERSUS.');
console.log('  Ctrl-C stops the game.\n');
if (!process.argv.includes('--no-open')) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', windowsVerbatimArguments: true }).on('error', () => { /* no browser to open: the address is printed */ });
}
