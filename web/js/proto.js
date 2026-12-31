// The wire protocol of internal/proto, version 1: little-endian, fixed layouts, strict lengths.
// 64-bit values are BigInt, except ping times, which stay below 2^53.

export const VERSION = 1;
export const HISTORY = 8;
export const MAX_REPORT = 32;
export const MAX_PLAYERS = 4;
// The fighters in the order of their numbers, which is the order of internal/gamedata.
export const ROSTER = ['ossa_vane', 'brug_tallow', 'adrian_frost', 'lola_sable', 'lucien_grave', 'tess_volt', 'noor_vesper', 'eden_ash'];
const HEAD = 20, PLAYER = 34, BRAWLER = 3; // sizes within a state
// stateSize is the length of a state of n players. More than two each have three bytes more, at the end.
export const stateSize = (n) => HEAD + n * (n > 2 ? PLAYER + BRAWLER : PLAYER);
// playersOf finds for how many players a message has this length, or 0.
const playersOf = (length, sizeFor) => [2, 3, 4].find((n) => sizeFor(n) === length) ?? 0;
const entrySize = (n) => (n > 2 ? 2 * n + 2 : 5);
export const MOVE_COUNT = 6;
export const BUTTON_MASK = 31;

export const T = {
  INPUT: 0x01, REPORT: 0x02, PING: 0x03, BEGIN: 0x04,
  MATCH_START: 0x81, SNAPSHOT: 0x82, FULL_STATE: 0x83, PONG: 0x84, ERROR: 0x85, MATCH_END: 0x86, NOTICE: 0x87, NAMES: 0x88, LOBBY: 0x89,
};
export const SOURCE_REAL = 0;
export const FULL = { PERIODIC: 0, RESYNC: 1, ATTACH: 2 };
export const END = { FINISHED: 0, SHUTDOWN: 1, INTERNAL: 2 };
export const NOTICE = { PEER_LEFT: 0, PEER_RETURNED: 1 };
export const CLOSE = { NORMAL: 1000, GOING_AWAY: 1001, POLICY: 1008, REPLACED: 4001, PREDICTION: 4002 };

export function encodeInput(frame, buttons, move) {
  const b = new Uint8Array(8), v = new DataView(b.buffer);
  b[0] = VERSION; b[1] = T.INPUT;
  v.setUint32(2, frame, true);
  b[6] = buttons; b[7] = move;
  return b;
}

export function encodeReport(first, sums) {
  if (sums.length < 1 || sums.length > MAX_REPORT) throw new RangeError('bad report size');
  const b = new Uint8Array(7 + 8 * sums.length), v = new DataView(b.buffer);
  b[0] = VERSION; b[1] = T.REPORT;
  v.setUint32(2, first, true);
  b[6] = sums.length;
  sums.forEach((s, i) => v.setBigUint64(7 + 8 * i, s, true));
  return b;
}

export function encodePing(seq, time) {
  const b = new Uint8Array(14), v = new DataView(b.buffer);
  b[0] = VERSION; b[1] = T.PING;
  v.setUint32(2, seq, true);
  v.setBigUint64(6, BigInt(Math.floor(time)), true);
  return b;
}

export const encodeBegin = () => new Uint8Array([VERSION, T.BEGIN]);

export const NAME_MAX = 12;
export const validName = (s) => s.length <= NAME_MAX && /^([A-Z0-9.'-]+( [A-Z0-9.'-]+)*)?$/.test(s);
// cleanName makes a valid name of anything that a player types. While typing, one space may end it.
export function cleanName(s, typing = false) {
  const n = String(s).normalize('NFD').toUpperCase().replace(/[^A-Z0-9 .'-]/g, '').replace(/ +/g, ' ').trimStart().slice(0, NAME_MAX);
  return typing ? n : n.trimEnd();
}

// A room code brings two friends together. Without vowels it spells no words,
// and a digit that looks like a letter counts as that letter.
export const ROOM_SIZE = 4;
const ROOM_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ3479', LOOKALIKE = { 2: 'Z', 5: 'S', 6: 'G', 8: 'B' };
export const cleanRoom = (s) => [...String(s).toUpperCase()].map((c) => LOOKALIKE[c] ?? c).filter((c) => ROOM_LETTERS.includes(c)).slice(0, ROOM_SIZE).join('');
export const newRoom = () => { let s = ''; while (s.length < ROOM_SIZE) { const n = crypto.getRandomValues(new Uint8Array(1))[0] >> 3; if (n < ROOM_LETTERS.length) s += ROOM_LETTERS[n]; } return s; };
// An invitation is the page's address with the code behind '#', which browsers do not send along.
export const invitation = (location, room) => `${location.origin}${location.pathname}${location.search}#room=${room}`;
export function invitedTo(hash) { const m = /^#room=([a-z0-9]{4})$/i.exec(hash), room = m ? cleanRoom(m[1]) : ''; return room.length === ROOM_SIZE ? room : ''; }

export class ProtocolError extends Error {}

const check = (ok, what) => { if (!ok) throw new ProtocolError(what); };

// nameAt reads a name that follows its length.
function nameAt(b, at) {
  check(at < b.length && at + 1 + b[at] <= b.length, 'name size');
  const name = String.fromCharCode(...b.subarray(at + 1, at + 1 + b[at]));
  check(validName(name), 'name');
  return name;
}

// decodeServer parses one binary message from the server. It throws ProtocolError.
export function decodeServer(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  check(b.length >= 2 && b.length <= 4096, 'bad size');
  check(b[0] === VERSION, 'unsupported version');
  const v = new DataView(b.buffer, b.byteOffset, b.length), n = b.length, type = b[1];
  switch (type) {
    case T.SNAPSHOT: {
      const players = playersOf(n, (k) => 15 + HISTORY * entrySize(k)), size = entrySize(players);
      check(players, 'snapshot size');
      const m = { type, frame: v.getUint32(2, true), checksum: v.getBigUint64(6, true), count: b[14], history: [] };
      check(m.count >= 1 && m.count <= HISTORY && m.count - 1 <= m.frame, 'snapshot count');
      for (let i = 0; i < HISTORY; i++) {
        // An entry holds the buttons and move of each player as b0, m0, b1, m1 and so on.
        const o = 15 + size * i, meta = b[o + 2 * players], e = { source: [] };
        for (let k = 0; k < players; k++) {
          const buttons = b[o + 2 * k], move = b[o + 2 * k + 1], source = (meta >> (2 * k)) & 3;
          check(!(buttons & ~BUTTON_MASK) && move < MOVE_COUNT && source < 3, 'snapshot entry');
          e[`b${k}`] = buttons; e[`m${k}`] = move; e.source.push(source);
        }
        e.forfeit = players > 2 ? b[o + size - 1] : meta >> 4;
        check(e.forfeit < 1 << players && (players !== 3 || meta < 64), 'snapshot entry');
        m.history.push(e);
      }
      return m;
    }
    case T.MATCH_START:
      check(n >= 31 && n <= 29 + MAX_PLAYERS && b[2] <= 1 && b[3] < n - 29, 'match start');
      return {
        type, resumed: b[2] === 1, slot: b[3], chars: [b[4], b[5], ...b.subarray(31)], seed: v.getBigUint64(6, true),
        frame: v.getUint32(14, true), tickNanos: v.getUint32(18, true), inputDelay: b[22],
        roomID: Array.from(b.subarray(23, 31), (x) => x.toString(16).padStart(2, '0')).join(''),
      };
    case T.FULL_STATE:
      check(playersOf(n - 11, stateSize) && b[2] < 3, 'full state');
      return { type, reason: b[2], checksum: v.getBigUint64(3, true), raw: b.slice(11) };
    case T.PONG:
      check(n === 18, 'pong');
      return { type, seq: v.getUint32(2, true), time: Number(v.getBigUint64(6, true)), frame: v.getUint32(14, true) };
    case T.ERROR:
      check(n >= 5 && b[4] <= 200 && n === 5 + b[4], 'error');
      return { type, code: v.getUint16(2, true), text: new TextDecoder().decode(b.subarray(5)) };
    case T.MATCH_END:
      check(n === 16 && b[2] < 3 && b[3] < 1 << MAX_PLAYERS, 'match end');
      return { type, reason: b[2], result: b[3], frame: v.getUint32(4, true), checksum: v.getBigUint64(8, true) };
    case T.NOTICE:
      check(n === 4 && b[2] < 2 && b[3] < MAX_PLAYERS, 'notice');
      return { type, code: b[2], slot: b[3] };
    case T.NAMES: {
      const names = [];
      for (let at = 2; at < n; at += 1 + b[at]) names.push(nameAt(b, at));
      check(names.length >= 2 && names.length <= MAX_PLAYERS, 'names');
      return { type, names };
    }
    case T.LOBBY: { // who waits in a private room; the first is the host
      check(n >= 6 && b[3] <= 1 && b[5] <= MAX_PLAYERS, 'lobby');
      const m = { type, you: b[2], starting: b[3] === 1, seconds: b[4], fighting: b[5], members: [] };
      for (let at = 6; at < n; at += 2 + b[at + 1]) { check(b[at] < ROSTER.length, 'lobby'); m.members.push({ char: b[at], name: nameAt(b, at + 1) }); }
      check(m.you < m.members.length && m.members.length <= MAX_PLAYERS, 'lobby');
      return m;
    }
  }
  throw new ProtocolError('unknown message type');
}

// decodeState reads the canonical encoding of a match state for display.
export function decodeState(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const s = {
    frame: v.getUint32(8, true), roundTimer: v.getUint16(12, true), phaseTimer: v.getUint16(14, true),
    phase: b[16], round: b[17], roundResult: b[18], matchResult: b[19], p: [],
  };
  const n = playersOf(b.length, stateSize), extra = HEAD + PLAYER * n;
  for (let i = 0; i < n; i++) {
    const o = HEAD + PLAYER * i;
    s.p.push({
      x: v.getInt32(o, true), y: v.getInt32(o + 4, true), vx: v.getInt32(o + 8, true), vy: v.getInt32(o + 12, true),
      health: v.getInt32(o + 16, true), actionFrame: v.getUint16(o + 20, true), stun: v.getUint16(o + 22, true),
      char: b[o + 24], facing: v.getInt8(o + 25), action: b[o + 26], move: b[o + 27], contact: b[o + 28],
      crouching: b[o + 29], prevMove: b[o + 30], bufMove: b[o + 31], bufTimer: b[o + 32], wins: b[o + 33],
    });
    if (n > 2) { const q = extra + BRAWLER * i; Object.assign(s.p[i], { other: b[q], hits: b[q + 1], safe: b[q + 2] }); }
  }
  return s;
}
