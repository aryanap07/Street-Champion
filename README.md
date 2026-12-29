<h1 align="center">Street Champion</h1>

<p align="center">
  A fighting game in the style of the mid-90s arcades. It runs in your browser,<br>
  with no engine, no sprite sheets and no sound files behind it.
</p>

<p align="center">
  <img src="web/docs/title.gif" width="640" alt="The title screen: Ossa Vane and Brug Tallow face each other at the harbour at sunset">
</p>

<p align="center">
  <a href="#play">Play</a> &nbsp;|&nbsp;
  <a href="#pick-a-side">Fighters</a> &nbsp;|&nbsp;
  <a href="#under-the-hood">Under the hood</a> &nbsp;|&nbsp;
  <a href="#change-it">Change it</a>
</p>

Fight the computer, or another player online. Everything you see and hear is made by code when the page opens. Both
fighters, both stages and the crowd are 84 KB of JavaScript. The synthesizer, the music and every punch are another 24
KB. The animation above is only a recording of it, and takes up more than 40 times the space of the art.

## Pick a side

<table>
  <tr>
    <td width="50%" align="center"><img src="web/docs/ossa.gif" alt="Ossa Vane knocks out Brug Tallow at the harbour"></td>
    <td width="50%" align="center"><img src="web/docs/brug.gif" alt="Brug Tallow, almost out of health, knocks out Ossa Vane in the workshop"></td>
  </tr>
  <tr>
    <th align="center">Ossa Vane</th>
    <th align="center">Brug Tallow</th>
  </tr>
  <tr>
    <td valign="top">A tide surveyor who fights with a folding sounding pole. Quick, with the longest reach in the game, and able to follow a light punch with either heavy attack. The price is a light frame: 950 health.</td>
    <td valign="top">Makes candles, and has the wax-hardened forearms to prove it. Slow, with 1100 health and the hardest punch and throw in the game. Block the heavy punch standing and the light kick crouching, if you can tell which is coming.</td>
  </tr>
</table>

A block doesn't stop a throw, but pressing throw the moment you are grabbed does. And don't rely on mashing: from NORMAL
up the computer notices, and on MASTER it waits for you and hits first.

## Play

1. Install [Node.js](https://nodejs.org) 22 or later.
2. [Download the game](https://github.com/aryanap07/Street-Champion/archive/refs/heads/main.zip) and unzip it.
3. In the `web` folder, open `play.cmd` (Windows) or `play.command` (Mac), or run `node play.mjs` on any system.

PRACTICE is against the computer, at four levels. VERSUS is against another player; open the page in two windows to try
both sides yourself. The game server isn't code-signed, so your system may block it. PRACTICE works without it.

<div align="center">

|                    | Keyboard A | Keyboard B | Gamepad      |
| ------------------ | :--------: | :--------: | :----------: |
| Move               | W A S D    | arrows     | stick or pad |
| Light, heavy punch | U, I       | A, S       | X, Y         |
| Light, heavy kick  | J, K       | Z, X       | A, B         |
| Throw              | L          | C          | L            |
| Block              | Space      | Space      | R            |

Esc pauses, F is full screen, M is mute. Keys can be changed under OPTIONS.

</div>

## Under the hood

The rules of the fight are a [Go package](internal/sim) with no floats, clocks or randomness from outside. The server
runs them 60 times a second; the browser runs the same code as WebAssembly. Your moves show immediately and are corrected
if the server disagrees, and the two compare checksums to be sure they are watching the same fight.

To see what the rules see, pause a PRACTICE match and turn on SHOW BOXES. Blue can be hit, red hits.

<p align="center">
  <img src="web/docs/boxes.gif" width="560" alt="A fight with boxes drawn over the fighters, blue where they can be hit and red where an attack lands">
</p>

Good places to start reading:

- [`web/js/art`](web/js/art) draws the fighters, stages and crowd, and [`crt.js`](web/js/crt.js) the picture tube around them
- [`synth.js`](web/js/synth.js) is the sound chip and [`music.js`](web/js/music.js) the score
- [`bot.js`](web/js/bot.js) is the computer player
- [`session.js`](web/js/session.js) and [`room.go`](internal/room/room.go) are the two ends of an online match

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

## Author

Aryan Patel. The tech stack, game design and physics are my ideas, I used AI to build the game.

## License

[MIT](LICENSE). The Go runtime and the websocket library have [their own licenses](web/LICENSES.txt).