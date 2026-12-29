# Street Champion: the browser client

The game as the player sees and hears it: a 384x224, 15-bit-colour arcade screen on a simulated
picture tube, FM music, and the connection to the Go server. Plain JavaScript modules, no
packages, no image or sound files: everything is drawn and synthesised by the code in `js/`.

## Play on this machine

Needs [Node.js](https://nodejs.org) 22 or later; servers for Windows, macOS and Linux are included.

- Windows: double-click `play.cmd`
- Mac: `play.command`, or `node play.mjs` in a terminal
- Linux: `node play.mjs`

The browser opens by itself. Choose PRACTICE to play the computer, or open the address in a second
window and choose VERSUS in both. Close the terminal window, or press Ctrl-C, to stop.

If the computer refuses to run the included server (macOS does so with unsigned downloads), the
launcher builds one, which needs Go. Without Go, PRACTICE still works.

| | Type A | Type B | Gamepad |
|---|---|---|---|
| Move | W A S D | arrows | stick or pad |
| Punch light, heavy | U I | A S | X Y |
| Kick light, heavy | J K | Z X | A B |
| Throw / block | L / Space | C / Space | L / R |
| Accept / back | Enter / Esc | | Start |

F is full screen, M is mute. OPTIONS changes keys, picture (TUBE, LINES, CLEAN), volumes, flashes
and the computer's level.

## Put it on a site

The Go server answers only `/ws` and `/healthz`, so a web server must serve this folder.

1. Serve `web/` (without `test/`, `bin/`, `.build/` and the scripts) over HTTPS, `.wasm` as `application/wasm`,
   compressed: `sim.wasm` is 4.5 MB, 1.25 MB gzipped.
2. Pass `/ws` on the same host to the game server, or put its address in `config.js`.
3. Set `DUEL_ALLOWED_ORIGINS` to the page's origin, or the server refuses every browser.
4. Send `X-Frame-Options: DENY`; a page cannot say that about itself.

After any change to `internal/sim` or `internal/gamedata`, run `./build.sh` and publish the folder
together with the new server. Otherwise the server turns players away and they see OLD EDITION.

## Tests

    ./build.sh               # once; also builds the server the tests use
    npm test                 # rules, protocol, input, sound, drawing, robustness (15 s)
    npm run test:net         # client sessions against the real server, with delay, cuts and restarts (2 min)
    npm run test:browser     # Chromium pages play, meet trouble and random keys; needs Playwright (4 min)

## Where things are

| | |
|---|---|
| `js/session.js`, `proto.js`, `clock.js` | online match: protocol, timing, prediction, reconnecting |
| `js/sim.js`, `sim.wasm` | the server's own rules, compiled from `internal/sim` by `cmd/wasm` |
| `js/local.js`, `bot.js` | practice and demo matches, the computer player |
| `js/fight.js`, `anim.js`, `fx.js` | what a fight looks and sounds like |
| `js/screens.js`, `ui.js`, `font.js` | all other screens, lettering |
| `js/gfx.js`, `crt.js` | the palette-based screen and the tube |
| `js/art/` | fighters, portraits, stages, crowd |
| `js/synth.js`, `music.js`, `audio.js` | the sound chip, the songs, playback |

Reasons for the choices are in `DECISIONS.md`. The licences of the Go runtime and the websocket library,
which are part of the programs here, are in `LICENSES.txt`; keep that file with every copy.
