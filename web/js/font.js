// Two typefaces, both drawn for this game. SMALL is an 8x8 bitmap face, one byte per row. BIG is a
// heavy cut-corner face for the logo, the announcements and the clock: polygons on a 10x14 grid,
// rasterised to pixels at whatever size, slant and colouring a caption needs.
const SMALL = {
  A: '386cc6c6fec6c6', B: 'fcc6c6fcc6c6fc', C: '3c66c0c0c0663c', D: 'f8ccc6c6c6ccf8', E: 'fec0c0f8c0c0fe',
  F: 'fec0c0f8c0c0c0', G: '3e60c0cec6663e', H: 'c6c6c6fec6c6c6', I: '7e18181818187e', J: '1e0c0c0ccccc78',
  K: 'c6ccd8f0d8ccc6', L: 'c0c0c0c0c0c0fe', M: 'c6eefed6c6c6c6', N: 'c6e6f6decec6c6', O: '7cc6c6c6c6c67c',
  P: 'fcc6c6fcc0c0c0', Q: '7cc6c6c6d6cc76', R: 'fcc6c6fcd8ccc6', S: '7ec0c07c0606fc', T: 'fe921038383838',
  U: 'c6c6c6c6c6c67c', V: 'c6c6c66c6c3810', W: 'c6c6c6d6feee44', X: 'c66c3810386cc6', Y: 'c6c66c38303030',
  Z: 'fe0c183060c0fe', '0': '7cc6ced6e6c67c', '1': '1878181818187e', '2': '7cc6061c70c0fe', '3': 'fc06063c0606fc',
  '4': '1c3c6cccfe0c0c', '5': 'fec0fc0606c67c', '6': '3c60c0fcc6c67c', '7': 'fec60c18303030', '8': '7cc6c67cc6c67c',
  '9': '7cc6c67e060c78', '.': '00000000003030', ',': '00000000303060', '!': '38383810003838', '?': '7cc60c18001818',
  '-': '0000007c000000', ':': '00303000303000', '/': '060c183060c000', "'": '30306000000000', '(': '18306060603018',
  ')': '60301818183060', '+': '003030fc303000', '%': 'c6cc183060cc8c', ';': '00303000303060', '#': '6cfe6c6cfe6c00',
  '&': '386c3876dccc76', '>': 'c06030183060c0', '<': '183060c0603018', '*': '006c38fe386c00', '=': '0000f800f80000',
};

// text draws SMALL. color is a palette entry; shadow, if given, is drawn one pixel right and down.
export function text(v, str, x, y, color, { shadow = -1, align = 0, scale = 1 } = {}) {
  str = String(str).toUpperCase();
  x = Math.round(x - align * str.length * 8 * scale);
  for (const [dx, c] of shadow >= 0 ? [[scale, shadow], [0, color]] : [[0, color]]) {
    for (let i = 0; i < str.length; i++) {
      const g = SMALL[str[i]];
      if (!g) continue;
      for (let r = 0; r < 7; r++) {
        const bits = parseInt(g.substr(r * 2, 2), 16);
        for (let b = 0; b < 8; b++) {
          if (!(bits & (128 >> b))) continue;
          if (scale === 1) v.plot(x + i * 8 + b + dx, y + r + dx, c);
          else v.rect(x + (i * 8 + b) * scale + dx, y + r * scale + dx, scale, scale, c);
        }
      }
    }
  }
}
export const hasGlyph = (ch) => ch === ' ' || ch in SMALL;

// BIG glyphs: outlines, then holes, as x,y pairs on a grid 10 wide and 14 high, y down.
const BIG = {
  A: ['0,14 0,4 3,0 7,0 10,4 10,14 7,14 7,10 3,10 3,14', '3,7 7,7 7,4.6 6,3 4,3 3,4.6'],
  B: ['0,0 7,0 10,2.5 10,5 8.6,7 10,9 10,11.5 7,14 0,14', '3,2.8 3,5.6 6.2,5.6 7,4.8 7,3.6 6.2,2.8', '3,8.4 3,11.2 6.2,11.2 7,10.4 7,9.2 6.2,8.4'],
  C: ['3,0 10,0 8.6,3 4,3 3,4 3,10 4,11 10,11 8.6,14 3,14 0,11 0,3'],
  D: ['0,0 6.5,0 10,3.5 10,10.5 6.5,14 0,14', '3,3 3,11 5.4,11 7,9.4 7,4.6 5.4,3'],
  E: ['0,0 10,0 8.8,3 3,3 3,5.5 8,5.5 7,8.5 3,8.5 3,11 10,11 8.8,14 0,14'],
  F: ['0,0 10,0 8.8,3 3,3 3,5.8 8,5.8 7,8.8 3,8.8 3,14 0,14'],
  G: ['3,0 10,0 8.6,3 4,3 3,4 3,10 4,11 7,11 7,9 5.4,9 5.4,6.4 10,6.4 10,14 3,14 0,11 0,3'],
  H: ['0,0 3,0 3,5.5 7,5.5 7,0 10,0 10,14 7,14 7,8.5 3,8.5 3,14 0,14'],
  I: ['1.5,0 8.5,0 8.5,2.8 6.5,2.8 6.5,11.2 8.5,11.2 8.5,14 1.5,14 1.5,11.2 3.5,11.2 3.5,2.8 1.5,2.8'],
  J: ['4,0 10,0 10,11 7,14 3,14 0,11 0,9 3,9 3,10 4,11 6,11 7,10 7,3 4,3'],
  K: ['0,0 3,0 3,5 6.6,0 10,0 5.8,6.5 10,14 6.6,14 3.9,9 3,10.2 3,14 0,14'],
  L: ['0,0 3,0 3,11 10,11 8.8,14 0,14'],
  M: ['0,0 3,0 5,4 7,0 10,0 10,14 7.4,14 7.4,5.6 5,10 2.6,5.6 2.6,14 0,14'],
  N: ['0,0 3,0 7,7.6 7,0 10,0 10,14 7,14 3,6.4 3,14 0,14'],
  O: ['3,0 7,0 10,3 10,11 7,14 3,14 0,11 0,3', '4,3 3,4 3,10 4,11 6,11 7,10 7,4 6,3'],
  P: ['0,0 7,0 10,3 10,6.5 7,9.4 3,9.4 3,14 0,14', '3,3 3,6.6 6,6.6 7,5.6 7,4 6,3'],
  R: ['0,0 7,0 10,3 10,6 7.8,8.6 10,14 6.8,14 4.8,9 3,9 3,14 0,14', '3,3 3,6.2 6,6.2 7,5.3 7,4 6,3'],
  S: ['3,0 10,0 8.7,3 4,3 3,3.8 3,4.8 4,5.6 7.4,5.6 10,8 10,11.2 7,14 0,14 1.3,11 6,11 7,10.2 7,9.2 6,8.4 2.6,8.4 0,6 0,2.8'],
  T: ['0,0 10,0 10,3 6.5,3 6.5,14 3.5,14 3.5,3 0,3'],
  U: ['0,0 3,0 3,10 4,11 6,11 7,10 7,0 10,0 10,11 7,14 3,14 0,11'],
  V: ['0,0 3,0 5,8.6 7,0 10,0 6.6,14 3.4,14'],
  W: ['0,0 2.6,0 2.9,8 5,4 7.1,8 7.4,0 10,0 9.2,14 7,14 5,9.6 3,14 0.8,14'],
  X: ['0,0 3.4,0 5,4 6.6,0 10,0 6.9,7 10,14 6.6,14 5,10 3.4,14 0,14 3.1,7'],
  Y: ['0,0 3.2,0 5,5 6.8,0 10,0 6.5,8.6 6.5,14 3.5,14 3.5,8.6'],
  Z: ['0,0 10,0 10,3 4,11 10,11 10,14 0,14 0,11 6,3 0,3'],
  0: ['3,0 7,0 10,3 10,11 7,14 3,14 0,11 0,3', '4,3 3,4 3,10 4,11 6,11 7,10 7,4 6,3'],
  1: ['3.5,0 6.8,0 6.8,11.2 9,11.2 9,14 1.5,14 1.5,11.2 3.8,11.2 3.8,4 1.5,4.6 1.5,2'],
  2: ['0,3 3,0 7,0 10,3 10,6 4,11 10,11 10,14 0,14 0,10.6 7,5 7,4 6,3 4,3 3,4 3,5 0,5'],
  3: ['0,0 10,0 10,3 7,5.6 10,8 10,11 7,14 0,14 0,11 6,11 7,10 7,9 6,8 3,8 3,5.4 6,3 0,3'],
  4: ['5,0 8.6,0 8.6,8 10,8 10,10.8 8.6,10.8 8.6,14 5.6,14 5.6,10.8 0,10.8 0,8', '5.6,8 5.6,3.6 3,8'],
  5: ['0,0 10,0 10,3 3,3 3,5.4 7,5.4 10,8.4 10,11 7,14 0,14 0,11 6,11 7,10 7,9.2 6,8.4 0,8.4'],
  6: ['3,0 9,0 9,3 4,3 3,4 3,5.4 7,5.4 10,8.4 10,11 7,14 3,14 0,11 0,3', '3,8.4 3,10 4,11 6,11 7,10 7,9.2 6.2,8.4'],
  7: ['0,0 10,0 10,4 5.6,14 2.2,14 6.6,4 6.6,3 0,3'],
  8: ['3,0 7,0 10,3 10,5 8.4,7 10,9 10,11 7,14 3,14 0,11 0,9 1.6,7 0,5 0,3', '4,3 3,4 3,4.8 4,5.6 6,5.6 7,4.8 7,4 6,3', '4,8.4 3,9.2 3,10 4,11 6,11 7,10 7,9.2 6,8.4'],
  9: ['3,0 7,0 10,3 10,11 7,14 1,14 1,11 6,11 7,10 7,8.6 3,8.6 0,5.6 0,3', '4,3 3,4 3,4.8 3.8,5.6 7,5.6 7,4 6,3'],
  '!': ['3,0 7,0 6.2,9 3.8,9', '3.4,10.6 6.6,10.6 6.6,14 3.4,14'],
  '.': ['0.6,10.8 3.8,10.8 3.8,14 0.6,14'],
};
const NARROW = { I: 8, '!': 7, '.': 4, 1: 9 };
const parsed = new Map();
function rings(ch) {
  if (!parsed.has(ch)) parsed.set(ch, BIG[ch].map((r) => r.split(' ').map((p) => p.split(',').map(Number))));
  return parsed.get(ch);
}
export const hasBig = (ch) => ch === ' ' || ch in BIG;

// caption rasterises BIG text to a sprite. shade(u, x, y) picks the face colour index at height
// u (0 top .. 1 bottom); edge is the outline colour and drop the colour of the extruded side.
export function caption(str, { height = 28, stretch = 1, slant = 0, gap = 1.6, shade = () => 1, edge = 2, drop = 0, depth = 0, light = 0 } = {}) {
  const s = height / 14, sx = s * stretch, pad = 3 + depth;
  let pen = 0;
  const glyphs = [];
  for (const ch of str.toUpperCase()) {
    if (ch !== ' ') glyphs.push([rings(ch), pen]);
    pen += (ch === ' ' ? 6 : NARROW[ch] ?? 10) + gap;
  }
  const lean = Math.abs(slant) * height, w = Math.ceil((pen - gap) * sx + lean) + pad * 2 + 1, h = Math.ceil(height) + pad * 2;
  const face = new Uint8Array(w * h);
  for (const [polys, at] of glyphs) {
    const pts = polys.map((r) => r.map(([x, y]) => [(x + at) * sx + slant * (14 - y) * s + (slant < 0 ? lean : 0) + pad, y * s + pad]));
    for (let y = 0; y < h; y++) {
      const cy = y + 0.5, xs = [];
      for (const r of pts) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [ax, ay] = r[j], [bx, by] = r[i];
        if ((ay > cy) !== (by > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) face[y * w + x] = 1;
    }
  }
  const px = new Uint8Array(w * h);
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && face[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y)) {
      const lit = light && (!at(x - 1, y) || !at(x, y - 1));
      px[y * w + x] = lit ? light : shade((y - pad) / height, x, y);
      continue;
    }
    let near = false;
    for (let d = 0; d <= depth && !near; d++) {
      const X = x - d, Y = y - d;
      if (d && at(X, Y)) { px[y * w + x] = drop; near = true; break; }
      near = at(X - 1, Y) || at(X + 1, Y) || at(X, Y - 1) || at(X, Y + 1) || at(X - 1, Y - 1) || at(X + 1, Y + 1) || at(X + 1, Y - 1) || at(X - 1, Y + 1);
      if (near) px[y * w + x] = edge;
    }
  }
  return { w, h, ox: w >> 1, oy: h >> 1, px };
}
