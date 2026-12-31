// The simulation is the server's own Go code compiled to WebAssembly (cmd/wasm). This wrapper
// only moves integers and canonically encoded states across the boundary.
import { decodeState, stateSize, MAX_PLAYERS, ROSTER } from './proto.js';

export const BTN = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, BLOCK: 16 };
export const MOVE = { NONE: 0, LP: 1, HP: 2, LK: 3, HK: 4, THROW: 5 };
export const MOVE_IDS = ['none', 'light_punch', 'heavy_punch', 'light_kick', 'heavy_kick', 'throw'];
export const PHASE = { INTRO: 0, FIGHT: 1, ROUND_END: 2, MATCH_END: 3 };
export const ACT = {
  IDLE: 0, WALK: 1, CROUCH: 2, BLOCK: 3, AIR: 4, LANDING: 5, MOVE: 6, HITSTUN: 7, BLOCKSTUN: 8,
  KNOCKDOWN: 9, THROW_HOLD: 10, GRABBED: 11, THROW_TECH: 12,
};
export { ROSTER };
export const SUB = 256;

// Slots of the module: one confirmed and one speculative state each for the live match and
// for the offline match, and a scratch slot.
export const SLOT = { CONFIRMED: 0, SHOWN: 1, LOCAL: 2, SCRATCH: 3 };

export async function loadSim(bytes, Go = globalThis.Go) {
  const go = new Go();
  const made = await WebAssembly.instantiate(bytes, go.importObject), instance = made.instance ?? made; // from bytes or from a compiled module
  go.run(instance); // parks in main(); exports stay callable
  const x = instance.exports;
  const size = stateSize(MAX_PLAYERS);
  if (x.scIOSize() !== size) throw new Error('sim.wasm does not match this client');
  const ptr = x.scIO() >>> 0;
  const io = () => new Uint8Array(x.mem.buffer, ptr, size); // the buffer moves when memory grows
  return {
    dataHash: BigInt.asUintN(64, x.scDataHash()).toString(16).padStart(16, '0'),
    create: (slot, seed, chars) => x.scNew(slot, BigInt.asIntN(64, seed), chars.length, chars.reduce((n, c, i) => n | c << (8 * i), 0)) === 1,
    // step makes dst the state after src, given one applied-input entry.
    step: (dst, src, e) => x.scStep(dst, src, e.b0 | e.m0 << 8 | e.b1 << 16 | e.m1 << 24, e.b2 | e.m2 << 8 | e.b3 << 16 | e.m3 << 24, e.forfeit),
    copy: (dst, src) => x.scCopy(dst, src),
    checksum: (slot) => BigInt.asUintN(64, x.scChecksum(slot)),
    load(slot, raw) { if (raw.length > size) return false; io().set(raw); return x.scLoad(slot, raw.length) === 1; },
    save(slot) { const n = x.scSave(slot); return io().slice(0, n); },
    phase(slot) { x.scSave(slot); return io()[16]; },
    view(slot) { const n = x.scSave(slot); return decodeState(io().subarray(0, n)); },
  };
}
