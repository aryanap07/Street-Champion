// Players for the network tests: the browser's session code, driven by the computer opponent.
import { newSim, sleep, memoryStorage } from '../helpers.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { createBot } from '../../js/bot.js';

const all = [];
export async function player(url, character, level = 2, room = '', name = '') {
  const sim = await newSim(), storage = memoryStorage(), bot = createBot(level);
  const s = new Session({ sim, url, room, name, store: tokenStore(storage), sample: () => bot(s.confirmed, s.slot) });
  s.storage = storage;
  s.maxAhead = 0; s.aheadSum = 0; s.views = 0; s.back = 0; s.lastShown = 0; s.revived = 0;
  s.timer = setInterval(() => {
    s.pump();
    const v = s.view();
    if (!v || s.status !== 'playing') return;
    s.views++; s.aheadSum += s.ahead; s.maxAhead = Math.max(s.maxAhead, s.ahead);
    if (v.frame < s.lastShown) s.back++;
    s.lastShown = v.frame;
    if (s.last?.round === v.round) s.revived += v.p.filter((p, i) => p.health > 0 && s.last.p[i].health <= 0).length;
    s.last = v;
  }, 8);
  s.join(character);
  all.push(s);
  return s;
}
export const until = async (what, f, ms) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`timed out: ${what}`); await sleep(20); } };
// begin starts the fight of a room as soon as its host sees this many players.
export const begin = async (players, many = players.length) => {
  const host = () => players.find((s) => s.status === 'queued' && s.lobby?.you === 0 && s.lobby.members.length === many);
  await until(`${many} in the room`, host, 8000);
  host().begin();
};
export const stopAll = () => all.splice(0).forEach((p) => { clearInterval(p.timer); p.leave(); });
