// Players for the network tests: the browser's session code, driven by the computer opponent.
import { newSim, sleep, memoryStorage } from '../helpers.mjs';
import { Session, tokenStore } from '../../js/session.js';
import { createBot } from '../../js/bot.js';

const all = [];
export async function player(url, character, level = 2) {
  const sim = await newSim(), storage = memoryStorage(), bot = createBot(level);
  const s = new Session({ sim, url, store: tokenStore(storage), sample: () => bot(s.confirmed, s.slot) });
  s.storage = storage;
  s.maxAhead = 0; s.aheadSum = 0; s.views = 0; s.back = 0; s.lastShown = 0;
  s.timer = setInterval(() => {
    s.pump();
    const v = s.view();
    if (!v || s.status !== 'playing') return;
    s.views++; s.aheadSum += s.ahead; s.maxAhead = Math.max(s.maxAhead, s.ahead);
    if (v.frame < s.lastShown) s.back++;
    s.lastShown = v.frame;
  }, 8);
  s.join(character);
  all.push(s);
  return s;
}
export const until = async (what, f, ms) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`timed out: ${what}`); await sleep(20); } };
export const stopAll = () => all.splice(0).forEach((p) => { clearInterval(p.timer); p.leave(); });
