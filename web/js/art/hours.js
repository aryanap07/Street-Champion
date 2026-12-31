// Time passes from round to round: the sun sets, the moon comes up, the day breaks. Nothing is
// painted twice for it. An hour is a change of light on a stage's palette: {all, parts, set}, where
// all is the light on everything, parts are [entries, light] under a light of their own, and set
// are [entries, colour, colour, ...] that change altogether. Lamps keep their colour (s.lamps).
// Light is [red, green, blue, how much is lost to grey].
import { blend, pack, ramp, unpack } from '../gfx.js';
import { STAGE_BASE } from './paint.js';

const CROWD = 160, WATCH = 32; // the watchers stand in the same light
function under(c, [r, g, b, grey = 0]) {
  const [x, y, z] = unpack(c), l = (x * 0.3 + y * 0.55 + z * 0.15) * grey, k = 1 - grey, to = (v) => Math.max(0, Math.min(31, Math.round(v)));
  return to((x * k + l) * r) | (to((y * k + l) * g) << 5) | (to((z * k + l) * b) << 10);
}
// plan works out once what becomes of each entry: a light, a colour, or nothing.
function plan(s, hour) {
  if (!hour) return null;
  if (hour.plan) return hour.plan;
  const p = Array(STAGE_BASE + s.colors.length).fill(hour.all);
  for (const c of s.lamps ?? []) p[c] = null;
  for (const [entries, light] of hour.parts ?? []) for (const c of entries) p[c] = light;
  for (const [entries, ...stops] of hour.set ?? []) ramp(entries.length, ...stops).forEach((c, i) => { p[entries[i]] = c; });
  return (hour.plan = p);
}
const at = (p, c, i) => (!p || p[i] === null ? c : typeof p[i] === 'number' ? p[i] : under(c, p[i]));

// light sets the palette of stage s for this tick. hour counts on from 0, the time of day it is
// painted for; in between two hours the colours are in between as well.
export function light(v, s, tick, hour = 0) {
  const { pal } = v;
  s.colors.forEach((c, i) => { pal[STAGE_BASE + i] = c; });
  s.animate(pal, tick);
  s.watch ??= s.crowdPalette.map((c) => (typeof c === 'string' ? pack(c) : c));
  s.watch.forEach((c, i) => { pal[CROWD + i] = c; });
  const day = [null, ...(s.hours ?? [])], k = Math.floor(hour), t = hour - k, a = plan(s, day[k % day.length]), b = plan(s, day[(k + 1) % day.length]);
  if (!a && (!b || !t)) return;
  const relight = (i) => { const c = pal[i], x = at(a, c, i); pal[i] = t ? blend(x, at(b, c, i), t) : x; };
  for (let i = STAGE_BASE + 1; i < STAGE_BASE + s.colors.length; i++) relight(i);
  for (let i = CROWD; i < CROWD + WATCH; i++) if (i & 15) relight(i);
}
