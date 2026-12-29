# Street Champion: proposal

A server-authoritative 1v1 fighting-game server (60 Hz) and a reference client.
Written before the code. Where the implementation later diverged, DECISIONS.md says so.

## 1. Directory layout

| Path | Role |
|---|---|
| `cmd/server` | entry point, listeners, signal handling, `-healthcheck` probe |
| `cmd/testclient` | reference client binary: `play` and `load` modes |
| `internal/gamedata` | versioned JSON (`go:embed`), strict validation, compiled integer tables |
| `internal/sim` | pure deterministic simulation: `Step`, `Checksum`, canonical codec |
| `internal/proto` | versioned binary messages, JSON handshake types, pooled buffers |
| `internal/room` | authoritative 60 Hz loop, input buffer, prediction, desync handling |
| `internal/net` | WebSocket endpoint, one reader and one writer per connection, limits (package `gamenet`) |
| `internal/match` | queue, room lifecycle, session tokens |
| `internal/client` | reference client library used by `cmd/testclient` and the harness |
| `internal/harness` | end-to-end network harness: latency, jitter, loss, reordering |
| `internal/config`, `internal/metrics` | environment config; Prometheus text exposition |

## 2. Frame numbering

`State.Frame` is the number of frames already simulated, which is also the index of the next
frame to simulate: the spec's **current**. Simulating frame N turns a state with `Frame==N` into
one with `Frame==N+1`. Every wire message about "frame N" means *the result of simulating frame N*.

Inputs are accepted for `[current+1, current+delay+4]`. With the default delay of 3 the window is
7 frames wide and a client that aims at `current+3` tolerates 2 frames of lateness.

## 3. Protocol (version 1)

Handshake: the first client frame is a JSON text message and the server answers with JSON text.

```
-> {"type":"hello","protocol_version":1,"character":"ossa_vane"}
-> {"type":"hello","protocol_version":1,"token":"..."}              (reattach)
<- {"type":"welcome","protocol_version":1,"token":"...","player_id":"...",
    "server_frame":0,"tick_interval_ns":16666666,"input_delay":3,"data_hash":"..."}
<- {"type":"error","protocol_version":1,"code":"...","message":"..."}
```

Everything afterwards is binary, little-endian, with a fixed layout per type. Header: `version u8, type u8`.
A message whose length differs from what its layout implies is malformed.

| Type | Dir | Body |
|---|---|---|
| `0x01` Input | C>S | frame u32, buttons u8, move u8 |
| `0x02` ChecksumReport | C>S | first frame u32, count u8 (1..32), count x u64 |
| `0x03` Ping | C>S | seq u32, client time u64 |
| `0x81` MatchStart | S>C | flags u8, slot u8, char u8 x2, seed u64, server frame u32, tick ns u32, input delay u8, room id 8 bytes |
| `0x82` Snapshot | S>C | see section 5 |
| `0x83` FullState | S>C | reason u8, checksum u64, canonical state |
| `0x84` Pong | S>C | seq u32, client time u64, server frame u32 |
| `0x85` Error | S>C | code u16, length u8, text |
| `0x86` MatchEnd | S>C | reason u8, result u8, frame count u32, checksum u64 |
| `0x87` Notice | S>C | code u8, slot u8 |

There is no field through which a client could state a position, health or damage.
Client messages are far below the 4 KB limit. Checksum reports are batched, because one input plus one
report per frame would already use the whole 120 messages/s allowance.

## 4. Move data and one example move

One JSON file per character plus `rules.json`, each with a `schema_version`. Boxes are
`[x, y, w, h]` in pixels, x forward from the fighter's origin, y up from the ground.
Speeds are integers in subpixels (1/256 px) per frame. `frames` must cover
`0 .. startup+active+recovery-1` exactly once, and `hit` boxes may appear only on active frames.

```json
{
  "id": "light_punch",
  "kind": "strike", "guard": "any", "air_usable": true,
  "startup": 4, "active": 3, "recovery": 9,
  "damage": 45, "damage_spread": 0, "hitstun": 14, "blockstun": 10,
  "knockback_hit": 900, "knockback_block": 1100,
  "cancel": {"from": 4, "to": 10, "on": "contact", "into": ["heavy_punch", "heavy_kick"]},
  "frames": [
    {"from": 0,  "to": 3,  "hurt": [[-15, 0, 30, 88]]},
    {"from": 4,  "to": 6,  "hurt": [[-15, 0, 30, 88], [15, 60, 26, 12]], "hit": [[14, 60, 36, 12]]},
    {"from": 7,  "to": 15, "hurt": [[-15, 0, 30, 88]]}
  ]
}
```

Timing: a press consumed on frame F sets move frame 0. The first active frame is F+startup. A fighter hit
on frame H acts again on H+hitstun. The attacker acts again on F+startup+active+recovery.

## 5. Snapshot and input echo

Broadcast every tick. Fixed 55 bytes, encoded once and shared.

```
version u8 | type u8 | frame u32 | checksum u64 | count u8 | 8 x entry
entry = p1 buttons u8, p1 move u8, p2 buttons u8, p2 move u8, meta u8
meta  = bits 0-1 p1 source, bits 2-3 p2 source (0 real, 1 predicted, 2 neutral),
        bits 4-5 forfeit mask (p1, p2)
```

Entry 0 is `frame`, entry i is `frame-i`. The MUST only needs entry 0. The other seven let a client
that missed up to seven consecutive snapshots still simulate every frame. A forfeit changes state without a
player input, so it is echoed as well; otherwise the client's checksum could not match.

## 6. Checksum

FNV-1a 64 (offset `0xcbf29ce484222325`, prime `0x100000001b3`) over the canonical encoding: every
`State` field in declaration order, players in slot order, each as a little-endian integer of its own
width. The same encoder produces the FullState payload, so there is a single definition. Memory layout is
never hashed.

## 7. Desync recovery

1. The server keeps `(frame, checksum)` for the last 120 frames.
2. Clients report checksums; a mismatch increments the desync metric and is logged (rate limited).
3. The server sends FullState(reason=resync), at most once per 5 s per player slot. The limit belongs to
   the slot, so reconnecting does not reset it.
4. The client replaces its state and resumes from the next snapshot.
5. Independently, a FullState is broadcast every 120 frames; a client that is missing frames adopts it.

## 8. Decisions for open questions

Values live in `internal/gamedata/data/rules.json` or in `room.Config`; DECISIONS.md has the rationale.

| Question | Decision |
|---|---|
| Characters | **Ossa Vane** (tide surveyor, long range) and **Brug Tallow** (candle-maker, heavy, short range) |
| Round timer | 60 s (3600 frames), 60-frame intro, 120-frame round end |
| Time-out | the larger share of health left wins the round |
| Tie in a round | double KO or equal shares at time-out: nobody is credited, the round is played again |
| Tie in a match | at most five rounds; then more wins take the match, and only equal wins are a draw |
| Blocking | costs 12 % of the strike's damage, but never the last health point |
| Throw tech | 7 frames after the grab; simultaneous grabs tech; a strike beats a throw on the same frame |
| Cancels | per-move frame window, trigger and target list; the cancel graph must be acyclic |
| Input buffer | presses are edge-triggered and held for 4 frames |
| RNG | in `State`, seeded explicitly; can add a damage spread to a move; no current move has one |
| Late, early, duplicate inputs | rejected and counted, never fatal; first input for a frame wins |
| Malformed messages | Error reply; the tenth in one connection disconnects |
| Rate limit | sliding window of 120 messages per second; the excess is dropped, sustained excess disconnects |
| "Predicted" for the abuse ratio | every frame with a missing input, repeated or neutral |
| Reconnect | each 10 s absence forfeits one round; the window re-arms when the next round starts |
| Finished match | ticking stops; clients have 10 s to leave; the room goes 30 s after the last one left |
