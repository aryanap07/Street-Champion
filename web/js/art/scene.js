// What all places share: the floor, which is drawn line by line at a different scroll speed per
// scanline, and the people who watch. The arena is 800 pixels wide, the camera shows 384 of them.
import { W, H } from '../gfx.js';
import { Paint, STAGE_BASE } from './paint.js';
import { bystander } from './crowd.js';
import { ZOOM } from './rig.js';

export const GROUND = 200;     // screen line of the fighters' feet
export const FLOOR_TOP = 172;
export const MARGIN = 20;      // how far the camera sees past the arena's walls, so a cornered fighter is whole
// The places are painted for a camera that moves from 0 to RANGE. The one that films a fight stands
// closer, by ZOOM, and has further to go: afar gives the place's own count for it.
const ARENA = 800, RANGE = ARENA - W + 2 * MARGIN, CLOSE = RANGE / (ARENA * ZOOM - W + 2 * MARGIN);
export const afar = (cam) => (cam + MARGIN) * CLOSE;
// A layer that scrolls at f times the camera's speed is this wide. Places count the camera's way from
// the left margin, 0 to RANGE.
export const wide = (f) => Math.ceil(W + RANGE * f) + 8;

// FACTOR is how much each line of the floor is enlarged. At GROUND it keeps pace with the fighters.
export const TEX = 1400; // width of a floor's texture; its middle, 600, is the middle of the arena
export const FACTOR = Array.from({ length: H - FLOOR_TOP }, (_, i) => 0.8 + (i / (GROUND - FLOOR_TOP)) * (1 / CLOSE - 0.8));

export function drawFloor(v, cam, texture, width = TEX) {
  const mid = cam - MARGIN + W / 2;
  for (let i = 0; i < FACTOR.length; i++) {
    const y = FLOOR_TOP + i, row = i * width, step = 1 / FACTOR[i];
    let u = mid - (W / 2) * step + 200; // 200: margin so that u stays positive
    for (let x = 0, o = y * W; x < W; x++, u += step) v.px[o + x] = texture[row + ((u | 0) % width)];
  }
}
// nearBy paints the row of things between the camera and the fight: [place, draw(paint, x)]. They
// pass by faster than the ground, and stay below the fighters' feet.
const PASS = 1.15 / CLOSE, LOW = 203;
export function nearBy(things) {
  const p = new Paint(wide(PASS), H - LOW);
  for (const [x, draw] of things) draw(p, Math.round(x * (p.w / 985)));
  return p;
}
export const drawNear = (v, cam, layer) => v.layer(layer, cam * PASS, LOW);
// drift lets n small things cross the picture: petals, embers. Each is a run of colours, near to far.
export function drift(v, cam, t, { n, colors, vx, vy, sway = 6, size = 2, top = 40, bottom = 200 }) {
  const high = bottom - top;
  for (let i = 0; i < n; i++) {
    const s = 0.7 + ((i * 37) % 10) / 14, a = i * 71.3 + t * vx * s - cam * 0.9 * s + Math.sin(t * 0.03 + i) * sway, b = i * 53.7 + t * vy * s;
    const x = Math.round(((a % (W + 20)) + W + 20) % (W + 20)) - 10, y = top + Math.round(((b % high) + high) % high), c = colors[i % colors.length], turn = (t + i * 9) >> 3 & 3;
    v.rect(x, y, turn & 1 ? size : 1, turn & 1 ? 1 : size, c);
  }
}
// floorOf paints a floor: paint(t, x, i) colours one point, i lines below the far edge.
export function floorOf(paint) {
  const t = new Paint(TEX, FACTOR.length);
  for (let i = 0; i < t.h; i++) for (let x = 0; x < TEX; x++) paint(t, x, i);
  return t;
}

export function crowdFrame(t, x, f, excited) {
  const beat = excited ? 9 : 26;
  return Math.floor((t + x * 7) / beat) % 2 ^ (f === 'a' ? 0 : 1) ? (excited ? 2 : 1) : (excited ? 1 : 0);
}

// watchers draws the crowd: [x, who, 'a' or 'b'], where the letters take turns in moving.
export function watchers(v, crowd, cam, t, excited, y = 180) {
  for (const [x, who, f] of crowd) { const at = x - cam * 0.76; v.sprite(bystander(who, crowdFrame(t, x, f, excited)), at, y, 10, { flip: at > W / 2 }); }
}
// flow turns a run of palette entries by one step at a time: water, fire and moving lights.
export function flow(pal, colors, run, step) {
  const from = run[0] - STAGE_BASE, n = run.length;
  for (let i = 0; i < n; i++) pal[run[i]] = colors[from + ((((i + step) % n) + n) % n)];
}
