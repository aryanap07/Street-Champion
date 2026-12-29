// Renders the score and the effects off the main thread, in the order they are asked for.
import { EFFECTS, renderSong } from './synth.js';
import { SONGS } from './music.js';

// Map lookups only: a name is never used to index an object, so 'constructor' or '__proto__' cannot reach the prototype.
const effects = new Map(Object.entries(EFFECTS));
const songs = new Map(Object.entries(SONGS));

self.onmessage = ({ data: { kind, name } }) => {
  const item = (kind === 'song' ? songs : effects).get(name);
  if (!item) throw new RangeError(`no ${kind} called ${name}`);
  const channels = kind === 'song' ? renderSong(item) : [item()];
  self.postMessage({ kind, name, channels }, channels.map((c) => c.buffer));
};
