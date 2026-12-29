// Renders the score and the effects off the main thread, in the order they are asked for.
import { EFFECTS, renderSong } from './synth.js';
import { SONGS } from './music.js';

// The names the game can ask for. A request is accepted only if it is one of them, and the
// function is then taken from the table by the name in the list, never by the request's own text.
const effectNames = Object.keys(EFFECTS);
const songNames = Object.keys(SONGS);
const canonical = (names, name) => names.find((n) => n === name);

self.onmessage = ({ data: { kind, name } }) => {
  const isSong = kind === 'song';
  const key = canonical(isSong ? songNames : effectNames, name);
  if (!key) throw new RangeError(`no ${isSong ? 'song' : 'effect'} called ${name}`);
  const channels = isSong ? renderSong(SONGS[key]) : [EFFECTS[key]()];
  self.postMessage({ kind, name, channels }, channels.map((c) => c.buffer));
};
