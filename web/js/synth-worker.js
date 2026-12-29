// Renders the score and the effects off the main thread, in the order they are asked for.
import { EFFECTS, renderSong } from './synth.js';
import { SONGS } from './music.js';

self.onmessage = ({ data: { kind, name } }) => {
  const channels = kind === 'song' ? renderSong(SONGS[name]) : [EFFECTS[name]()];
  self.postMessage({ kind, name, channels }, channels.map((c) => c.buffer));
};
