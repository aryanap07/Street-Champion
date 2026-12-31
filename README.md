<h1 align="center">Street Champion</h1>

<p align="center">
  <i>Come to the house when the clock strikes twelve. Bring nobody. Bring your hands.<br>
  Win, and what you owe me is forgotten. Lose, and stay for breakfast.</i><br>
  N. Vesper
</p>

<p align="center">
  <img src="web/docs/title.gif" width="640" alt="The title screen: Noor Vesper and Eden Ash in front of the ballroom of the Midnight House">
</p>

<p align="center">
  <a href="#play">Play</a> &nbsp;|&nbsp;
  <a href="#the-eight">The eight</a> &nbsp;|&nbsp;
  <a href="#four-in-a-room">Four in a room</a> &nbsp;|&nbsp;
  <a href="#under-the-hood">Under the hood</a> &nbsp;|&nbsp;
  <a href="#change-it">Change it</a> &nbsp;|&nbsp;
  <a href="#host-it">Host it</a>
</p>

Seven people got that letter, on black paper. One of them has gone missing, so his sister put on his jacket and came
instead.

Street Champion is a 2D fighting game in the style of the mid-90s arcades, and it runs in a browser. Fight the computer,
a stranger online, or up to three friends at once. There is no game engine in it, and there are no sprite sheets, sound
files or fonts to load. Code makes all of it when the page opens:

<p align="center">
  <img src="web/docs/making.gif" width="872" alt="Lola's kick, Vera's staff and Magnus's fists, each shown three times side by side: as joints and bones, as plain shapes, and as finished pixels in the game">
</p>

The blue points are hair and cloth. Nobody posed those; they are weights on short chains, and they follow every move.

## The eight

<p align="center">
  <img src="web/docs/select.gif" width="560" alt="The select screen: each of the eight fighters in turn, with a large portrait, at home">
</p>

<table>
  <tr>
    <td width="50%" align="center"><img src="web/docs/vera.gif" alt="Vera Cross knocks out Magnus Hale on the quay under a low moon"></td>
    <td width="50%" align="center"><img src="web/docs/magnus.gif" alt="Magnus Hale knocks out Lucien Grave in front of the iron gates in his foundry"></td>
  </tr>
  <tr>
    <td valign="top"><b>Vera Cross</b>, last of her unit<br><i>"I have walked out of worse places. You have not."</i><br><br>Her steel staff has the longest reach in the game. Keep them at the far end of it, because she can't take much.</td>
    <td valign="top"><b>Magnus Hale</b>, the smith<br><i>"I build things that do not break. Stand still a moment."</i><br><br>Slow, with the most health, the hardest punch and the hardest throw. He only needs to be right a few times.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/adrian.gif" alt="Adrian Frost knocks out Tess Volt in the records room of the old police station"></td>
    <td align="center"><img src="web/docs/lola.gif" alt="Lola Sable knocks out Adrian Frost on the stage of the Rose Theatre"></td>
  </tr>
  <tr>
    <td valign="top"><b>Adrian Frost</b>, the detective<br><i>"You have the right to remain standing. While you can."</i><br><br>The quickest feet and the quickest hands. His punches are the weakest here, so land more of them.</td>
    <td valign="top"><b>Lola Sable</b>, star of the Rose Theatre<br><i>"Every eye is on me. Yours should be on my left foot."</i><br><br>A light kick opens the way for a heavy punch, and only Magnus has a harder heavy kick.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/lucien.gif" alt="Lucien Grave knocks out Vera Cross between tanks of black roses"></td>
    <td align="center"><img src="web/docs/tess.gif" alt="Tess Volt knocks out Lola Sable in the lantern room of the lighthouse, in a storm"></td>
  </tr>
  <tr>
    <td valign="top"><b>Lucien Grave</b>, the doctor<br><i>"This will not hurt. That is what I tell everybody."</i><br><br>His uppercut stuns longer than any other punch or kick. It is also the shortest, so get close first.</td>
    <td valign="top"><b>Tess Volt</b>, keeper of the lighthouse<br><i>"The dark is full of things. They are afraid of me."</i><br><br>Her light kick is a slide, the longest light attack there is, and it has to be blocked low. She has the least health of all.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/noor.gif" alt="Noor Vesper knocks out Lola Sable in the Midnight House"></td>
    <td align="center"><img src="web/docs/eden.gif" alt="Eden Ash knocks out Noor Vesper on the platform of the last train"></td>
  </tr>
  <tr>
    <td valign="top"><b>Noor Vesper</b>, lady of the Midnight House<br><i>"You came. They always come."</i><br><br>She fights with one open hand and rests the other behind her back. No light punch reaches as far as hers.</td>
    <td valign="top"><b>Eden Ash</b>, the one without a letter<br><i>"I asked nicely at every door. This is the last door."</i><br><br>More health than most, and a light punch that runs into a heavy one, even off a guard. A good first choice.</td>
  </tr>
</table>

Each has a home stage, a habit while waiting, a secret, and something to say to each of the others before the first bell.
Look under FIGHTERS in the menu.

## Play

1. Install [Node.js](https://nodejs.org) 22 or later.
2. [Download the game](https://github.com/aryanap07/Street-Champion/archive/refs/heads/main.zip) and unzip it.
3. In the `web` folder, open `play.cmd` (Windows) or `play.command` (Mac), or run `node play.mjs` on any system.

PRACTICE is against the computer, at four levels. VERSUS finds you another player; open the page in two windows to try
both sides yourself. The game server isn't code-signed, so your system may block it. PRACTICE works without it.

<div align="center">

|                    | Keyboard A | Keyboard B | Gamepad      |
| ------------------ | :--------: | :--------: | :----------: |
| Move               | W A S D    | arrows     | stick or pad |
| Light, heavy punch | U, I       | A, S       | X, Y         |
| Light, heavy kick  | J, K       | Z, X       | A, B         |
| Throw              | L          | C          | L            |
| Block              | Space      | Space      | R            |

Esc pauses, F is full screen, M is mute. Keys can be changed under OPTIONS.<br>
Phones and tablets get buttons on the screen.

</div>

A block doesn't stop a throw, but pressing throw the moment you are grabbed does. And don't rely on mashing: from
NORMAL up the computer notices, and tries one answer after another until something works.

## Four in a room

<p align="center">
  <img src="web/docs/brawl.gif" width="560" alt="Four fighters brawl in the abandoned hospital, and two of them are knocked out">
</p>

Choose PLAY FRIENDS, make a room and send the link. Two fight a duel. Three or four fight all at once, everybody against
everybody, and the last one standing takes the round. Two rounds win.

## Under the hood

<p align="center">
  <img src="web/docs/boxes.gif" width="560" alt="A fight with boxes drawn over the fighters, blue where they can be hit and red where an attack lands">
</p>

This is what the rules see: blue can be hit, red hits. Pause a PRACTICE match and turn on SHOW BOXES to get the same view.

**One set of rules, run twice.** The fight is a [Go package](internal/sim) with no floats, no clock and no outside
randomness. The server runs it 60 times a second, and the browser runs the same code as WebAssembly. Your moves show at
once, are rolled back if the server disagrees, and both sides compare checksums to be sure they are watching the same fight.

**Drawn in code.** Each fighter has about 80 poses, which are shaded and inked in pixels when the page opens. All eight
fighters, their stages and the crowds are 412 KB of JavaScript. The recording at the top of this page is over 13 times
that size.

**A sound chip instead of sound files.** The synthesizer, the music and every punch fit in 22 KB.

**Small to run.** One core of a 2.1 GHz Xeon has carried 320 duels at once and skipped fewer than one tick in 7,000.
[`loadtest.sh`](scripts/loadtest.sh) measures your own machine.

Good places to start reading: [`web/js/art`](web/js/art) for the drawing, [`synth.js`](web/js/synth.js) for the sound,
[`bot.js`](web/js/bot.js) for the computer player, and [`session.js`](web/js/session.js) with
[`room.go`](internal/room/room.go) for the two ends of an online match.

## Change it

Every speed, hit box and damage value is in [a few JSON files](internal/gamedata/data). Change a number, rebuild, and
fight with the result. You need [Go](https://go.dev) 1.27.5 or later, and on Windows a shell such as Git Bash.

```sh
web/build.sh                # rebuilds the browser's rules and the servers
node web/play.mjs           # play it
go test ./...               # test the server and the rules
cd web && npm test          # test the browser client
```

If a change would allow an infinite combo, the game refuses to start and tells you which move is to blame. After any
change to the rules, expect `go test` to object: it compares the fight, frame by frame, with a recording.

## Host it

One small container serves both the page and the game. Try it at http://localhost:8080:

```sh
docker build -t street-champion .
docker run -p 8080:8080 -e DUEL_ALLOWED_ORIGINS=http://localhost:8080 street-champion
```

On your own Ubuntu server, with a name that leads to it, one command installs what is missing, gets the certificate and
starts the game. Run it again after `git pull` to update.

```sh
sudo scripts/host.sh play.example.com
```

On a platform that runs containers:

- Set `DUEL_ALLOWED_ORIGINS` to the address of your site, such as `https://play.example.com`. The server won't start
  without it.
- It listens on port 8080, or on `PORT` if your host sets that.
- Run a single instance, because players only meet others on the same one.
- Behind Cloudflare, also set `DUEL_TRUSTED_PROXIES=private,cloudflare`, or many players count as one visitor.

The other settings are in [`config.go`](internal/config/config.go).

## Author

Aryan Patel. The tech stack, game design and physics are my ideas, I used AI to build the game.

Found a bug, or a combo that should not work? [Tell me](https://github.com/aryanap07/Street-Champion/issues).

## License

[MIT](LICENSE). The Go runtime and the websocket library have [their own licenses](web/LICENSES.txt).
