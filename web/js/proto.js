// The wire protocol of internal/proto, version 1: little-endian, fixed layouts, strict lengths.
// 64-bit values are BigInt, except ping times, which stay below 2^53.

export const VERSION = 1;
export const HISTORY = 8;
export const MAX_REPORT = 32;
export const STATE_SIZE = 88;
export const MOVE_COUNT = 6;
export const BUTTON_MASK = 31;

export const T = {
  INPUT: 0x01, REPORT: 0x02, PING: 0x03,
  MATCH_START: 0x81, SNAPSHOT: 0x82, FULL_STATE: 0x83, PONG: 0x84, ERROR: 0x85, MATCH_END: 0x86, NOTICE: 0x87,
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

export class ProtocolError extends Error {}

const check = (ok, what) => { if (!ok) throw new ProtocolError(what); };

// decodeServer parses one binary message from the server. It throws ProtocolError.
export function decodeServer(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  check(b.length >= 2 && b.length <= 4096, 'bad size');
  check(b[0] === VERSION, 'unsupported version');
  const v = new DataView(b.buffer, b.byteOffset, b.length), n = b.length, type = b[1];
  switch (type) {
    case T.SNAPSHOT: {
      check(n === 55, 'snapshot size');
      const m = { type, frame: v.getUint32(2, true), checksum: v.getBigUint64(6, true), count: b[14], history: [] };
      check(m.count >= 1 && m.count <= HISTORY && m.count - 1 <= m.frame, 'snapshot count');
      for (let i = 0; i < HISTORY; i++) {
        const o = 15 + 5 * i, meta = b[o + 4];
        const e = {
          b0: b[o], m0: b[o + 1], b1: b[o + 2], m1: b[o + 3],
          forfeit: (meta >> 4) & 3, source: [meta & 3, (meta >> 2) & 3],
        };
        check(!(e.b0 & ~BUTTON_MASK) && !(e.b1 & ~BUTTON_MASK) && e.m0 < MOVE_COUNT && e.m1 < MOVE_COUNT &&
          e.source[0] < 3 && e.source[1] < 3 && meta >> 6 === 0, 'snapshot entry');
        m.history.push(e);
      }
      return m;
    }
    case T.MATCH_START:
      check(n === 31 && b[2] <= 1 && b[3] <= 1, 'match start');
      return {
        type, resumed: b[2] === 1, slot: b[3], chars: [b[4], b[5]], seed: v.getBigUint64(6, true),
        frame: v.getUint32(14, true), tickNanos: v.getUint32(18, true), inputDelay: b[22],
        roomID: Array.from(b.subarray(23, 31), (x) => x.toString(16).padStart(2, '0')).join(''),
      };
    case T.FULL_STATE:
      check(n === 11 + STATE_SIZE && b[2] < 3, 'full state');
      return { type, reason: b[2], checksum: v.getBigUint64(3, true), raw: b.slice(11) };
    case T.PONG:
      check(n === 18, 'pong');
      return { type, seq: v.getUint32(2, true), time: Number(v.getBigUint64(6, true)), frame: v.getUint32(14, true) };
    case T.ERROR:
      check(n >= 5 && b[4] <= 200 && n === 5 + b[4], 'error');
      return { type, code: v.getUint16(2, true), text: new TextDecoder().decode(b.subarray(5)) };
    case T.MATCH_END:
      check(n === 16 && b[2] < 3 && b[3] <= 3, 'match end');
      return { type, reason: b[2], result: b[3], frame: v.getUint32(4, true), checksum: v.getBigUint64(8, true) };
    case T.NOTICE:
      check(n === 4 && b[2] < 2 && b[3] <= 1, 'notice');
      return { type, code: b[2], slot: b[3] };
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
  for (let i = 0; i < 2; i++) {
    const o = 20 + 34 * i;
    s.p.push({
      x: v.getInt32(o, true), y: v.getInt32(o + 4, true), vx: v.getInt32(o + 8, true), vy: v.getInt32(o + 12, true),
      health: v.getInt32(o + 16, true), actionFrame: v.getUint16(o + 20, true), stun: v.getUint16(o + 22, true),
      char: b[o + 24], facing: v.getInt8(o + 25), action: b[o + 26], move: b[o + 27], contact: b[o + 28],
      crouching: b[o + 29], prevMove: b[o + 30], bufMove: b[o + 31], bufTimer: b[o + 32], wins: b[o + 33],
    });
  }
  return s;
}
