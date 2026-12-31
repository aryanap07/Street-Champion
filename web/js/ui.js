// Fixed palettes and small drawing helpers shared by all screens.
import { ramp } from './gfx.js';
import { caption, text } from './font.js';
import { FIGHTERS, bakeFirst } from './anim.js';

export const C = {
  BLACK: 0, WHITE: 1, GREY: 2, DARK: 3, YELLOW: 4, ORANGE: 5, RED: 6, MAROON: 7, CYAN: 8, BLUE: 9, NAVY: 10, GREEN: 11, CREAM: 12, BROWN: 13, STEEL: 14, INK: 15,
};
const UI = ['#000000', '#f8f8f8', '#a0a0b0', '#383848', '#f8e030', '#f89018', '#e02020', '#701018', '#60e0f0', '#2860d8', '#101848', '#30c048', '#f8e8b8', '#684020', '#606880', '#080410'];
export const FX = 6 * 16;
const FXC = ['#000000', '#f8f8f8', '#f8f080', '#f8b030', '#e85818', '#a02010', '#c0f0f8', '#60b0f0', '#2858c0', '#d8c0a0', '#a08070', '#705048', '#f8f0c8', '#e0c890', '#b0f0d8', '#209490'];
// Caption banks: 1..8 face from top to bottom, 9 edge, 10 extrusion, 11 light rim.
export const GOLD = 1, STEELY = 7, HOT = 13;
const face = (...stops) => [0, ...ramp(8, ...stops)];
const STYLES = {
  [GOLD]: [...face('#f8f8d0', '#f8e040', '#f8a010', '#a83808', '#f8c030', '#f8f080'), ...ramp(1, '#200808', '#200808'), ...ramp(1, '#901010', '#901010'), ...ramp(1, '#ffffff', '#ffffff')],
  [STEELY]: [...face('#f8f8f8', '#a0d0f8', '#3070d0', '#102870', '#6098e8', '#e0f0f8'), ...ramp(1, '#080820', '#080820'), ...ramp(1, '#183080', '#183080'), ...ramp(1, '#ffffff', '#ffffff')],
  [HOT]: [...face('#f8f0a0', '#f89030', '#e02818', '#780818', '#d82818', '#f8a040'), ...ramp(1, '#180408', '#180408'), ...ramp(1, '#480810', '#480810'), ...ramp(1, '#ffffff', '#ffffff')],
};
export const P1 = 2, P2 = 4;             // first of two banks each
export const SEAT_BANK = [P1, P2, 8, 14]; // by seat
export const FACES = 32;                 // two banks for each of the roster, on the select screen
export const SEAT_COLOR = [C.CYAN, C.ORANGE, C.GREEN, C.RED];
// winners lists the players in a result mask; more than one have drawn.
export const winners = (mask) => [0, 1, 2, 3].filter((i) => (mask >> i) & 1);

// namesOf gives the names to show for a match: what the players call themselves, else their
// fighters. Several of the same fighter are numbered like their seats.
export const namesOf = (characters, chars, given = []) => chars.map((c, i) => {
  if (given[i]) return given[i];
  const { name } = characters[c], alone = !chars.some((o, k) => k !== i && o === c);
  return (chars.length > 2 ? name.split(' ')[0] : name) + (alone ? '' : ` ${i + 1}`); // several share one line
});
// fit shortens a name to a width in dots.
export const fit = (name, width) => (name.length * 8 <= width ? name : `${name.slice(0, Math.floor(width / 8) - 1).trimEnd()}.`);

export function loadPalettes(v) {
  v.setBank(0, UI); v.setBank(6, FXC);
  for (const b in STYLES) v.setBank(Number(b), STYLES[b]);
}
// loadFighters puts the fighters' colours in place; the same fighter wears another set for each player.
export function loadFighters(v, chars) {
  bakeFirst(chars);
  chars.forEach((c, i) => v.setBank(SEAT_BANK[i], FIGHTERS[c].PALETTES[chars.slice(0, i).filter((o) => o === c).length]));
}

const cache = new Map();
// big returns a ready caption sprite. The face darkens to a horizon two thirds down.
export function big(str, height = 34, { slant = 0.22, stretch = 1, depth = 3, gap = 1.6 } = {}) {
  const key = `${str}|${height}|${slant}|${stretch}|${depth}|${gap}`;
  if (!cache.has(key)) {
    cache.set(key, caption(str, { height, slant, stretch, gap, depth, edge: 9, drop: 10, light: height > 16 ? 11 : 0, shade: (u) => 1 + Math.min(7, Math.max(0, Math.floor(u * 8))) }));
  }
  return cache.get(key);
}
export const say = (v, str, x, y, color = C.WHITE, align = 0.5, scale = 1) => text(v, str, x, y, color, { shadow: C.INK, align, scale });

// frame draws a bevelled panel.
export function panel(v, x, y, w, h, fill = C.NAVY) {
  v.rect(x, y, w, h, C.INK); v.rect(x + 1, y + 1, w - 2, h - 2, C.CREAM); v.rect(x + 2, y + 2, w - 3, h - 3, C.BROWN); v.rect(x + 3, y + 3, w - 6, h - 6, fill);
}
export function wrap(str, width) {
  const lines = [''];
  for (const word of str.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > width) lines.push(word); else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}
