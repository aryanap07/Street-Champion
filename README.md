# Street Champion

A one-on-one fighting game in the style of mid-90s arcade boards. It runs in the browser, against the computer or
another player online. There is no engine underneath, and the game loads no images or sound files.

<img src="web/docs/fight.gif" width="600" alt="A round at the harbour, ending in a knockout">

## Play

1. Install [Node.js](https://nodejs.org) 22 or later.
2. [Download the game](https://github.com/aryanap07/Street-Champion/archive/refs/heads/main.zip) and unzip it.
3. In the `web` folder, open `play.cmd` (Windows) or `play.command` (Mac), or run `node play.mjs` on any system.

PRACTICE is against the computer, at four levels. VERSUS is against another player; open the page in two windows to
try both sides yourself. The game server isn't code-signed, so your system may block it. PRACTICE works without it.

|                    | Keyboard A | Keyboard B | Gamepad      |
| ------------------ | ---------- | ---------- | ------------ |
| Move               | W A S D    | arrows     | stick or pad |
| Light, heavy punch | U, I       | A, S       | X, Y         |
| Light, heavy kick  | J, K       | Z, X       | A, B         |
| Throw              | L          | C          | L            |
| Block              | Space      | Space      | R            |

Esc pauses, F is full screen, M is mute. Keys can be changed under OPTIONS.

## The fighters

<img src="web/docs/versus.jpg" width="600" alt="Ossa Vane and Brug Tallow on the versus screen">

**Ossa Vane** is a tide surveyor who fights with a folding sounding pole. Quick, with the longest reach in the game,
and able to follow a light punch with either heavy attack. The price is a light frame: 950 health.

**Brug Tallow** makes candles and has the wax-hardened forearms to prove it. Slow, with 1100 health and the hardest
punch and throw in the game. The heavy punch must be blocked standing and the light kick crouching, so up close you
have to guess.

A block doesn't stop a throw, but pressing throw the moment you are grabbed does. And don't rely on mashing: from
NORMAL up the computer notices, and on MASTER it waits for you and hits first.

## Under the hood

The fighters, stages and lettering are painted when the page opens, at 384x224 with 15 colors to a palette. A small FM
synthesizer plays the music and every punch. See [`art/`](web/js/art), [`synth.js`](web/js/synth.js) and
[`crt.js`](web/js/crt.js), which does the picture tube.

The rules of the fight are a [Go package](internal/sim) with no floats, clocks or randomness from outside. The server
runs them 60 times a second; the browser runs the same code as WebAssembly. Your moves show immediately and are
corrected if the server disagrees, and the two compare checksums to be sure they are watching the same fight. See
[`room.go`](internal/room/room.go) and [`session.js`](web/js/session.js).

To see what the rules see, pause a PRACTICE match and turn on SHOW BOXES. Blue can be hit, red hits.

<img src="web/docs/boxes.jpg" width="600" alt="Ossa's pole hitting Brug, with the hit and hurt boxes drawn over the fighters">

## Change it

Every speed, hit box and damage value is in [a few JSON files](internal/gamedata/data). Change a number, rebuild, and
fight with the result. You need [Go](https://go.dev) 1.27.5 or later, and on Windows a shell such as Git Bash.

```sh
web/build.sh         # rebuilds the browser's rules and the servers
node web/play.mjs    # play it
```

If a change would allow an infinite combo, the game refuses to start and tells you which move is to blame.

```sh
go test ./...                  # server and rules
cd web && npm test             # browser client
```

After a change to the rules, expect `go test` to object: it compares the fight, frame by frame, with a recording.

## Host it

Serve the `web` folder over HTTPS and pass `/ws` on the same address to the server, which is built by the
[`Dockerfile`](Dockerfile) and listens on port 8080. Set `DUEL_ALLOWED_ORIGINS` to your site, such as
`https://play.example.com`, or the server won't start, and `DUEL_TRUSTED_PROXIES` to the address of your proxy, such
as `10.0.0.5/32`, or all players count as one visitor and only ten can connect. Always publish the page and the server
from the same build. The other settings are in [`config.go`](internal/config/config.go).

## License

[MIT](LICENSE). The Go runtime and the websocket library have [their own licenses](web/LICENSES.txt).
