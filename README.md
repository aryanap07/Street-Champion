<h1 align="center">Street Champion</h1>

<p align="center">
  A fighting game in the style of the mid-90s arcades. It runs in your browser,<br>
  with no engine, no sprite sheets and no sound files behind it.
</p>

<p align="center">
  <img src="web/docs/title.gif" width="640" alt="The title screen: Noor Vesper and Eden Ash in front of the ballroom of the Midnight House">
</p>

<p align="center">
  <a href="#play">Play</a> &nbsp;|&nbsp;
  <a href="#eight-fighters">Fighters</a> &nbsp;|&nbsp;
  <a href="#bring-your-friends">Friends</a> &nbsp;|&nbsp;
  <a href="#under-the-hood">Under the hood</a> &nbsp;|&nbsp;
  <a href="#change-it">Change it</a>
</p>

Fight the computer, another player online, or up to three friends at once. Everything you see and hear is made by code
when the page opens. Eight fighters, their eight home stages and the crowds are 412 KB of JavaScript. The synthesizer, the
music and every punch are another 22 KB. The animation above is only a recording of it, and takes up over 13 times the
space of the art.

## Eight fighters

<p align="center">
  <img src="web/docs/select.gif" width="560" alt="The select screen: each of the eight fighters in turn, with a large portrait, at home">
</p>

No two of them stand, walk, wait or win alike. Leave one alone for a few seconds and you will see a habit. Hair and
clothes are weights on short chains, so they follow every move, and the wind where there is any. Each fighter has a home
stage, and each round of a match is fought there at another time of day.

They also know each other. Noor has written seven letters on black paper: come to the house at midnight, win, and what
you owe me is forgotten. Everybody has a reason to go. Every pair has something to say before the first bell, and
FIGHTERS in the menu tells who they are, what they want, and what they would rather keep to themselves.

<table>
  <tr>
    <td width="50%" align="center"><img src="web/docs/vera.gif" alt="Vera Cross knocks out Magnus Hale on the quay under a low moon"></td>
    <td width="50%" align="center"><img src="web/docs/magnus.gif" alt="Magnus Hale knocks out Lucien Grave in front of the iron gates in his foundry"></td>
  </tr>
  <tr>
    <th align="center">Vera Cross</th>
    <th align="center">Magnus Hale</th>
  </tr>
  <tr>
    <td valign="top">Ten of her unit went into Saint Grave's hospital, and she came out. Her folding steel staff has the longest reach in the game, and a light punch runs into either heavy attack. The price is a light frame: 950 health.</td>
    <td valign="top">The smith who made the gates of the Midnight House and never asked what they were for. Slow, with 1100 health and the hardest punch and throw of all. A crouching guard doesn't stop the heavy punch.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/adrian.gif" alt="Adrian Frost knocks out Tess Volt in the records room of the old police station"></td>
    <td align="center"><img src="web/docs/lola.gif" alt="Lola Sable knocks out Adrian Frost on the stage of the Rose Theatre"></td>
  </tr>
  <tr>
    <th align="center">Adrian Frost</th>
    <th align="center">Lola Sable</th>
  </tr>
  <tr>
    <td valign="top">A detective with an empty holster and one case he can't close. The quickest feet and the quickest hands: any light hit runs into a heavy punch. The price is damage: both punches and the light kick are the weakest here.</td>
    <td valign="top">The star of the Rose Theatre: red dress, heels, a rose in her hair, and one seat that is always sold and always empty. Her light kick leads into a heavy punch, and only Magnus's heavy kick hits harder than hers.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/lucien.gif" alt="Lucien Grave knocks out Vera Cross between tanks of black roses"></td>
    <td align="center"><img src="web/docs/tess.gif" alt="Tess Volt knocks out Lola Sable in the lantern room of the lighthouse, in a storm"></td>
  </tr>
  <tr>
    <th align="center">Lucien Grave</th>
    <th align="center">Tess Volt</th>
  </tr>
  <tr>
    <td valign="top">The doctor of a hospital that closed nineteen years ago. He grows black roses there. He has 1050 health and an uppercut that stuns longer than any other punch or kick. It is also the shortest, so get close first.</td>
    <td valign="top">The keeper of the old lighthouse, who has seen what moves when the light goes out. Her light kick is a slide, the longest light attack there is. Crouch to block it. The price is 920 health, the least of all.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/noor.gif" alt="Noor Vesper knocks out Lola Sable in the Midnight House"></td>
    <td align="center"><img src="web/docs/eden.gif" alt="Eden Ash knocks out Noor Vesper on the platform of the last train"></td>
  </tr>
  <tr>
    <th align="center">Noor Vesper</th>
    <th align="center">Eden Ash</th>
  </tr>
  <tr>
    <td valign="top">The lady of the Midnight House, who fights with one open hand and keeps the other behind her back. No light punch reaches as far as hers. She doesn't hurry, and with 930 health she can't afford to be caught.</td>
    <td valign="top">She rode into town in her brother's jacket to find him, and got no letter. She came anyway. 1020 health, a steady guard, and a light punch that runs into a heavy one.</td>
  </tr>
</table>

A block doesn't stop a throw, but pressing throw the moment you are grabbed does. Every fighter's chains are listed under
HOW TO PLAY. And don't rely on mashing: from NORMAL up the computer notices, and tries one answer after another until
something works.

## Play

1. Install [Node.js](https://nodejs.org) 22 or later.
2. [Download the game](https://github.com/aryanap07/Street-Champion/archive/refs/heads/main.zip) and unzip it.
3. In the `web` folder, open `play.cmd` (Windows) or `play.command` (Mac), or run `node play.mjs` on any system.

PRACTICE is against the computer, at four levels. VERSUS asks for your name, then finds you another player; open the
page in two windows to try both sides yourself. The game server isn't code-signed, so your system may block it.
PRACTICE works without it.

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

It works on phones and tablets too, with buttons on the screen. While you wait for a rival you can warm up against the
computer; the real fight cuts in when they arrive.

## Bring your friends

<p align="center">
  <img src="web/docs/brawl.gif" width="560" alt="Four fighters brawl in the abandoned hospital, and two of them are knocked out">
</p>

Choose PLAY FRIENDS, make a room and send the link. Up to four fit in, and whoever made the room starts the fight. Two
fight a duel. Three or four fight all at once, everybody against everybody, and the last one standing takes the round.
Either way, two rounds win. If you are knocked out, you are back in the next round.

## Under the hood

The rules of the fight are a [Go package](internal/sim) with no floats, clocks or randomness from outside. The server
runs them 60 times a second; the browser runs the same code as WebAssembly. Your moves show immediately and are corrected
if the server disagrees, and the two compare checksums to be sure they are watching the same fight.

One core of a 2.1 GHz Xeon has carried 320 duels at once, which is 640 players, and skipped fewer than one tick in 7,000.
[`loadtest.sh`](scripts/loadtest.sh) measures your own machine.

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

One small container serves both the page and the game. Try it on your own machine first, at http://localhost:8080:

```sh
docker build -t street-champion .
docker run -p 8080:8080 -e DUEL_ALLOWED_ORIGINS=http://localhost:8080 street-champion
```

For another port, say 3000, change it in both places: `-p 3000:8080` and `http://localhost:3000`.

To put it online, you need an Ubuntu server and a name that leads to it. This installs what is missing, gets the
certificate and starts the game, and starts it again after a crash or a restart. Run it again after `git pull` to update.

```sh
sudo scripts/host.sh play.example.com
```

On a hosting platform that runs containers, set `DUEL_ALLOWED_ORIGINS` to the address of your site, such as
`https://play.example.com`; without it the server won't start. It listens on port 8080, or on `PORT` if your host sets
that. Run a single instance, because players only meet others on the same one.

Behind Cloudflare, also set `DUEL_TRUSTED_PROXIES=private,cloudflare`. Otherwise many players count as one visitor, and
only 32 of them can connect. The other settings are in [`config.go`](internal/config/config.go).

## Author

Aryan Patel. The tech stack, game design and physics are my ideas, I used AI to build the game.

## License

[MIT](LICENSE). The Go runtime and the websocket library have [their own licenses](web/LICENSES.txt).