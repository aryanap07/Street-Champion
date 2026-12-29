# Street Champion

A one-on-one arcade fighting game in the style of the mid-1990s, for the browser: online against another player, or alone
against the computer.

**To play:** install [Node.js](https://nodejs.org) 22 or later, then start `web/play.cmd` (Windows), `web/play.command` (Mac) or
`node web/play.mjs` (Linux). Controls and hosting are in [web/README.md](web/README.md).

Open source under the [MIT License](LICENSE). Parts by others are listed in [web/LICENSES.txt](web/LICENSES.txt).

## The server

A server-authoritative 1v1 fighting-game server in Go, with a reference client. The server simulates every match at a fixed
60 Hz. Clients send only inputs, simulate from what the server says it applied, and prove with checksums that they agree.

- [PROPOSAL.md](PROPOSAL.md): protocol tables, data format, checksum definition
- [DECISIONS.md](DECISIONS.md): every decision with its tradeoff, and the test evidence

## Setup

Needs Go 1.27.5 or later. The one dependency is vendored.

```bash
go build -o bin/ ./cmd/...
```

```bash
DUEL_ALLOW_NO_ORIGIN=true ./bin/server
```

In a second terminal, play a match between two bots, here over a simulated bad network:

```bash
./bin/testclient -latency 60ms -jitter 20ms -loss 0.02 -reorder 0.05
```

With Docker:

```bash
docker build -t streetchampion:local .
```

```bash
docker run --rm -p 8080:8080 --memory 512m -e DUEL_ALLOW_NO_ORIGIN=true streetchampion:local
```

The image is built from `scratch`, runs as uid 65532 and checks its own health. On SIGTERM the server stops accepting, tells the players and exits within 5 seconds.

## Configuration

Environment variables, validated at startup. All problems are reported together, and the server exits with status 2.

| Variable | Default | Meaning |
|---|---|---|
| `DUEL_ENV` | `development` | `production` requires TLS |
| `DUEL_ADDR` | `:8080` | game listener: `/ws` and `/healthz` |
| `DUEL_ADMIN_ADDR` | `127.0.0.1:9090` | admin listener: `/healthz`, `/metrics`, pprof |
| `DUEL_TLS_CERT`, `DUEL_TLS_KEY` | | certificate and key files |
| `DUEL_TLS_UPSTREAM` | `false` | a proxy in front terminates TLS |
| `DUEL_ALLOWED_ORIGINS` | | comma-separated origins, such as `https://play.example.com` |
| `DUEL_ALLOW_NO_ORIGIN` | `false` | accept clients that send no Origin (not browsers) |
| `DUEL_TRUSTED_PROXIES` | | CIDR prefixes whose `X-Forwarded-For` is believed |
| `DUEL_MAX_ROOMS` | `500` | rooms, including finished ones for their last 30 s |
| `DUEL_MAX_CONNS_PER_IP` | `10` | 1 to 10 |
| `DUEL_QUEUE_CAP` | `1000` | 2 to 1000 |
| `DUEL_INPUT_DELAY` | `3` | frames, 0 to 10 |
| `DUEL_PPROF` | `false` | needs a loopback admin address or an admin token |
| `DUEL_ADMIN_TOKEN` | | at least 16 characters; then required as a bearer token for metrics and pprof |
| `DUEL_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |
| `GOMEMLIMIT` | 80% of the container's memory | Go's own variable |

## Architecture

```
client <-> gamenet reader ---- inbox channel ---> room goroutine (owns all state)
       <-- gamenet writer <--- queue of 64 <------ one shared, reference-counted buffer
                 match: queue, tokens, room lifecycle
```

| Package | Role |
|---|---|
| `internal/sim` | pure `Step(State, FrameInputs) State` and `Checksum(State)`; no I/O, clocks, goroutines, floats or maps |
| `internal/gamedata` | the embedded JSON, validated and compiled to integer tables |
| `internal/proto` | binary messages, JSON handshake, pooled buffers |
| `internal/room` | the 60 Hz loop: input window, prediction, snapshots, desyncs, forfeits |
| `internal/net` | WebSocket endpoint and limits |
| `internal/match` | pairing and session tokens |
| `internal/client` | reference client and simulated bad network |

Rooms never block on clients. A client whose queue is full is disconnected. A panic ends one connection or one room, not the process.

## Netcode model

- The server steps exactly once per tick and never waits or catches up. Ticks it misses are skipped, logged and counted.
- *Current* is the next frame to simulate. Inputs are accepted for `current+1` to `current+delay+4`; there is no rewind.
- A missing input is replaced by the last one for up to 6 frames, then by neutral.
- Every snapshot names the inputs that were applied and whether each was real, predicted or neutral. A client that simulates them reaches the same checksum even on predicted frames.
- Clients report their checksums. A mismatch is logged and answered with a full state, at most every 5 s per player. Everyone gets a full state every 120 frames.
- A disconnected player has 10 s to return with the token before forfeiting the round.

The reference client adds no local prediction: the player sees the match one round trip plus the input delay after pressing a button.

## Tests

```bash
go vet ./... && go test -race ./...
```

`go test -short ./...` shortens the network harness from about 70 s to about 20 s.

```bash
go test ./internal/proto -run xxx -fuzz 'FuzzDecodeClient$' -fuzztime=60s
```

```bash
go test -run xxx -bench . ./internal/sim ./internal/proto ./internal/room
```

Golden files change only on purpose. Add a DECISIONS.md entry that explains the change, regenerate with the command below, and copy the digest it prints into that entry.
The test fails until the entry has it.

```bash
go test ./internal/sim -run TestGolden -v -update-golden=D-031
```

## Performance

The tick path (drain inputs, step, checksum, encode, enqueue) takes 0.72 µs and does not allocate.

### Load test

**These results are indicative only.** The gate calls for the load generator on a separate machine, and none was available. Server and generator shared
one VM, pinned to two vCPUs each: Intel Xeon at 2.10 GHz (KVM), 4 vCPUs, 15 GiB RAM, Go 1.27.5.

| | 100 rooms, 60 s, run 1 | 100 rooms, 60 s, run 2 | 500 rooms, 45 s (stretch) |
|---|---|---|---|
| Ticks per room and second | 60.00 | 59.99 | 59.96 |
| Tick duration p50 | 28.6 µs | 36.6 µs | 11.2 µs |
| **Tick duration p99** | **1.63 ms** | **1.91 ms** | 9.72 ms |
| **Overruns** (interval > 17.67 ms) | **10,777 (2.99%)** | **14,773 (4.10%)** | 269,655 (19.8%) |
| Skipped ticks | 0 | 0 | 1,142 |
| Desyncs | 0 | 0 | 0 |
| Checksums verified by the server | 720,772 | 720,566 | 2,728,248 |
| Server CPU time, peak memory | 24 s, 49 MiB | 29 s, 49 MiB | 77 s, 173 MiB |

How to read the overruns: tick duration starts when the ticker fires, so it includes the time the runtime takes to wake the goroutine. As a control,
100 tickers that do **nothing** on the same two CPUs had a p99 wake-up delay of 1.13 ms and 0.73% overruns, because an idle Go runtime waits for timers with
millisecond precision. The rest is scheduling behind network writes. No tick was skipped at 100 rooms. At 500 rooms two vCPUs are too few.

Top five by own CPU time at 100 rooms (run 2):

| Function | Share |
|---|---|
| `internal/runtime/syscall/linux.Syscall6` (socket writes and reads) | 28.2% |
| `runtime.futex` | 3.9% |
| `runtime.lock2` | 3.9% |
| `runtime.unlock2` | 3.0% |
| `runtime.selectgo` | 2.6% |

None of the game's own code appears: the cost is the kernel and the scheduler, one write per client and tick.

To repeat it on one machine:

```bash
scripts/loadtest.sh 100 60
```

To run the real gate, start the server on machine A. Metrics must be reachable, so set a token; B's address is trusted so that the generator can spread its clients over many addresses:

```bash
DUEL_ALLOW_NO_ORIGIN=true DUEL_ADMIN_ADDR=:9090 DUEL_ADMIN_TOKEN="$TOKEN" DUEL_PPROF=true DUEL_TRUSTED_PROXIES="$B_IP/32" ./bin/server
```

Then start the generator on machine B, with the same token:

```bash
DUEL_ADMIN_TOKEN="$TOKEN" ./bin/testclient -mode load -rooms 100 -duration 60s -xff -url "ws://$A_IP:8080/ws" -metrics "http://$A_IP:9090/metrics"
```

## Adding a character

1. Copy `internal/gamedata/data/ossa_vane.json` to a new file and edit it. Boxes are `[x, y, width, height]` in pixels, x forward and y up. Speeds are 1/256 pixel per frame.
2. Give every move `frames` that cover it completely, with `hit` boxes on exactly the active frames.
3. Append the file to `characterFiles` in `internal/gamedata/gamedata.go`. The position is the wire ID, so never reorder the list.
4. Run `go test ./internal/gamedata ./internal/sim`. The loader explains what is wrong with the data, including moves that would allow an infinite combo.

Existing golden files stay valid, because they use only the first two characters. The data hash changes, so clients that send it in their hello must be updated together with the server.
