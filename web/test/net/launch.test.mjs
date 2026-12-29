// The launcher that players start: page and server come up, fit together, and go away again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { WEB, sleep } from '../helpers.mjs';

async function launch(folder) { // PATH holds no Go
  const p = spawn(process.execPath, [join(folder, 'play.mjs'), '--no-open'], { env: { PATH: '/nowhere', DUEL_ALLOW_NO_ORIGIN: 'false' } });
  let said = ''; p.stdout.on('data', (d) => { said += d; }); p.stderr.on('data', (d) => { said += d; });
  for (let i = 0; i < 200 && !said.includes('Ctrl-C'); i++) await sleep(50);
  const url = /http:\S+/.exec(said)?.[0];
  assert.ok(url, said);
  return { url, said, stop: async () => { const gone = new Promise((r) => { p.once('exit', r); }); p.kill('SIGINT'); await gone; await sleep(200); await assert.rejects(fetch(url), 'the page is still served'); } };
}
const copy = (t) => { const at = join(mkdtempSync(join(tmpdir(), 'street champion ')), 'web'); mkdirSync(at); for (const f of ['play.mjs', 'serve.mjs', 'index.html', 'package.json']) cpSync(WEB + f, join(at, f)); t.after(() => rmSync(dirname(at), { recursive: true })); return at; };
const program = `server-${process.platform}-${process.arch}${process.platform === 'win32' ? '.exe' : ''}`;

test('starts without Go, on other ports if the usual ones are taken', async (t) => {
  assert.ok(existsSync(join(WEB, 'bin', program)), 'run build.sh');
  const at = copy(t); mkdirSync(join(at, 'bin')); cpSync(join(WEB, 'bin', program), join(at, 'bin', program));
  const busy = []; for (const port of [8000, 8080]) await new Promise((r) => { const s = createServer(); s.once('error', r); s.listen(port, '127.0.0.1', () => { busy.push(s); r(); }); });
  const g = await launch(at), u = new URL(g.url), ws = u.searchParams.get('server');
  assert.ok(u.port !== '8000' && ws, g.said); assert.match(g.said, /VERSUS: open/);
  assert.equal((await fetch(g.url)).status, 200);
  // Exactly this page may talk to the server.
  const knock = (origin) => fetch(ws.replace('ws:', 'http:'), { headers: { origin } }).then((r) => r.status);
  assert.equal(await knock('http://evil.example'), 403);
  assert.notEqual(await knock(u.origin), 403);
  await g.stop(); await assert.rejects(fetch(ws.replace('ws:', 'http:')), 'the server still runs');
  for (const s of busy) s.close();
});

test('a server program that does not run leaves practice, and says so', async (t) => {
  const at = copy(t); mkdirSync(join(at, 'bin')); writeFileSync(join(at, 'bin', program), 'not a program');
  const g = await launch(at);
  assert.match(g.said, /only PRACTICE works/); assert.equal((await fetch(g.url)).status, 200);
  await g.stop();
});
