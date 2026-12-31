// The places to fight in: one is home to each fighter, in the fighters' order. Each builds its
// layers once and draws them with parallax.
import { harbour } from './harbour.js';
import { foundry } from './foundry.js';
import { records } from './records.js';
import { theatre } from './theatre.js';
import { ward } from './ward.js';
import { lantern } from './lantern.js';
import { midnight } from './midnight.js';
import { platform } from './platform.js';

export { GROUND, MARGIN, afar } from './scene.js';
const PLACES = [harbour, foundry, records, theatre, ward, lantern, midnight, platform], built = [];
export const STAGES = PLACES.length;
export function stage(i) { return (built[i] ??= PLACES[i]()); }
