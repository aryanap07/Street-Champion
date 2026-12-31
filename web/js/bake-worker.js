// Draws the fighters' poses and moving portraits off the main thread. A message lists the fighters to
// draw first; null is the answer when all are done.
import { FIGHTERS, STILLS, poseNames, sprite, still } from './anim.js';
import { PHASES, portrait } from './art/portraits.js';

const left = FIGHTERS.map((_, char) => poseNames(char)), faces = FIGHTERS.map(() => [...Array.from({ length: PHASES - 1 }, (_, i) => i + 1), 'blink', 'charm', 'fury', 'win', 'lose']);
const stills = FIGHTERS.flatMap((_, char) => STILLS.map((kind) => [char, kind])); // the page cannot open without these
let order = left.map((_, char) => char);
self.onmessage = ({ data }) => {
  const first = [].concat(data).filter((c) => Number.isInteger(c) && c >= 0 && c < left.length);
  order = [...new Set([...first, ...order])];
};
function next() {
  if (stills.length) {
    const [char, kind] = stills.shift(), img = still(char, kind);
    self.postMessage({ char, mood: kind, img }, [img.px.buffer]);
    setTimeout(next, 0);
    return;
  }
  const char = order.find((c) => faces[c].length || left[c].length);
  if (char === undefined) { self.postMessage(null); return; }
  if (faces[char].length) { // a portrait is on show as soon as its fighter is pointed at
    const face = faces[char].shift(), blink = face === 'blink', mood = typeof face === 'string' && !blink ? face : null, img = portrait(char, mood ?? 'set', mood || blink ? 0 : face, blink);
    self.postMessage({ char, face, mood, img }, [img.px.buffer]);
  } else {
    const name = left[char].shift(), img = sprite(char, name);
    self.postMessage({ char, name, img }, (img.parts ?? [{ img }]).flatMap((p) => (p.img ? [p.img.px.buffer] : [])));
  }
  setTimeout(next, 0); // lets a message in
}
next();
