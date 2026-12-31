<h1 align="center">Street Champion</h1>

<p align="center">
  <b>A 1990s-style arcade fighting game that runs in your web browser.</b>
</p>

<p align="center">
  <img src="web/docs/title.gif" width="640" alt="The title screen: Noor Vesper and Eden Ash in front of the ballroom of the Midnight House">
</p>

<p align="center">
  <a href="#play">Play</a> &nbsp;|&nbsp;
  <a href="#controls">Controls</a> &nbsp;|&nbsp;
  <a href="#how-to-win">How to win</a> &nbsp;|&nbsp;
  <a href="#the-fighters">Fighters</a> &nbsp;|&nbsp;
  <a href="#play-with-friends">Friends</a> &nbsp;|&nbsp;
  <a href="#how-it-is-made">How it is made</a> &nbsp;|&nbsp;
  <a href="#change-the-game">Change it</a> &nbsp;|&nbsp;
  <a href="#put-it-online">Put it online</a>
</p>

Noor Vesper lives in the Midnight House, and seven people owe her something. One night she sends each of them the same
letter, on black paper:

> *Come to the house when the clock strikes twelve. Bring nobody. Bring your hands.*
> *Win, and what you owe me is forgotten. Lose, and stay for breakfast.*

Six of them come. The seventh has gone missing, so his sister Eden puts on his jacket and comes in his place.

With Noor herself, that makes eight fighters. Choose one, then fight the computer, another player, or up to three friends
at the same time.

The game contains no finished drawings and no recordings. Code draws everything you see and plays everything you hear.
[See how](#how-it-is-made), or start playing.

## Play

1. Install [Node.js](https://nodejs.org), version 22 or newer. It is a free program that runs the game on your computer.
2. [Download the game](https://github.com/aryanap07/Street-Champion/archive/refs/heads/main.zip) (about 60 MB) and unzip it.
3. Open the unzipped folder, `Street-Champion-main`, then the `web` folder inside it, and start the game:
   - **Windows:** double-click `play.cmd`.
   - **Mac:** double-click `play.command`.
   - **Linux:** open a terminal in the `web` folder and run `node play.mjs`.

The game opens in your browser. A small text window opens too: leave it open while you play, because closing it stops the
game.

**For your first match, choose PRACTICE.** It is against the computer, and it teaches you the controls one by one before
the fight begins. There are four levels, from EASY to MASTER, under OPTIONS.

<details>
<summary><b>Something went wrong?</b></summary>

- **The browser did not open.** Copy the address from the text window into your browser.
- **The Mac refuses to open `play.command`.** Open Terminal in the `web` folder and run `node play.mjs`.
- **Your computer warns about an unknown program.** That is the game server, which connects two players. It has no paid
  signature, so some computers block it. PRACTICE works without it.

</details>

## Controls

There are two keyboard layouts. You start with type A. Under OPTIONS you can change to type B, or choose your own keys.

<div align="center">

|             | Keyboard, type A | Keyboard, type B | Gamepad (Xbox names) |
| ----------- | :--------------: | :--------------: | :------------------: |
| Walk        | A, D             | left, right arrow | stick or D-pad      |
| Jump        | W                | up arrow         | up                   |
| Crouch      | S                | down arrow       | down                 |
| Light punch | U                | A                | X                    |
| Heavy punch | I                | S                | Y                    |
| Light kick  | J                | Z                | A                    |
| Heavy kick  | K                | X                | B                    |
| Throw       | L                | C                | LB                   |
| Block       | Space            | Space            | RB                   |

</div>

Esc pauses a match against the computer, or lets you leave an online one. F is full screen, and M turns the sound off.
Phones and tablets show buttons on the screen.

## How to win

Empty your rival's health bar within 60 seconds. If time runs out, whoever has more health left wins the round. Win two
rounds and you win the match.

- **Mix light and heavy attacks.** Light ones are quick. Heavy ones are slower, but do more than twice the damage.
- **Hold block when they attack.** Crouch to block a light kick. Stand to block an attack from the air, or Magnus's heavy
  punch.
- **Throw someone who keeps blocking.** A block can't stop a throw. To escape one, press throw the moment you are grabbed.
- **Join attacks into a combo.** When a light attack lands, press the next one at once, and it hits before your rival can
  recover. Every fighter has different combos. HOW TO PLAY in the menu lists them all.

Repeating one attack won't take you far. From NORMAL up, the computer notices and looks for an answer.

## The fighters

<p align="center">
  <img src="web/docs/select.gif" width="560" alt="The select screen: each of the eight fighters in turn, with a large portrait, at home">
</p>

New to fighting games? Start with Eden.

<table>
  <tr>
    <td width="50%" align="center"><img src="web/docs/vera.gif" alt="Vera Cross knocks out Magnus Hale on the quay under a low moon"></td>
    <td width="50%" align="center"><img src="web/docs/magnus.gif" alt="Magnus Hale knocks out Lucien Grave in front of the iron gates in his foundry"></td>
  </tr>
  <tr>
    <td valign="top"><b>Vera Cross</b>, a soldier, the last of her unit<br><i>"I have walked out of worse places. You have not."</i><br><br>Her steel staff reaches further than any other attack. Keep your distance, because she can't take many hits.</td>
    <td valign="top"><b>Magnus Hale</b>, a blacksmith<br><i>"I build things that do not break. Stand still a moment."</i><br><br>He has the most health, the hardest punch and the hardest throw. He is also the slowest, so choose your moment.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/adrian.gif" alt="Adrian Frost knocks out Tess Volt in the records room of the old police station"></td>
    <td align="center"><img src="web/docs/lola.gif" alt="Lola Sable knocks out Adrian Frost on the stage of the Rose Theatre"></td>
  </tr>
  <tr>
    <td valign="top"><b>Adrian Frost</b>, a detective<br><i>"You have the right to remain standing. While you can."</i><br><br>He has the fastest feet and the fastest punches. Each punch does little damage, so land a lot of them.</td>
    <td valign="top"><b>Lola Sable</b>, the star of the Rose Theatre<br><i>"Every eye is on me. Yours should be on my left foot."</i><br><br>Her heavy kick is one of the two hardest. When her light kick lands, follow it with a heavy punch.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/lucien.gif" alt="Lucien Grave knocks out Vera Cross between tanks of black roses"></td>
    <td align="center"><img src="web/docs/tess.gif" alt="Tess Volt knocks out Lola Sable in the lantern room of the lighthouse, in a storm"></td>
  </tr>
  <tr>
    <td valign="top"><b>Lucien Grave</b>, a doctor<br><i>"This will not hurt. That is what I tell everybody."</i><br><br>His heavy punch, an uppercut, stuns longer than any other punch or kick. It has a short reach, so get close first.</td>
    <td valign="top"><b>Tess Volt</b>, a lighthouse keeper<br><i>"The dark is full of things. They are afraid of me."</i><br><br>Her light kick is a long slide along the floor, and only a crouching block stops it. She has the least health.</td>
  </tr>
  <tr>
    <td align="center"><img src="web/docs/noor.gif" alt="Noor Vesper knocks out Lola Sable in the Midnight House"></td>
    <td align="center"><img src="web/docs/eden.gif" alt="Eden Ash knocks out Noor Vesper on the platform of the last train"></td>
  </tr>
  <tr>
    <td valign="top"><b>Noor Vesper</b>, the lady of the Midnight House<br><i>"You came. They always come."</i><br><br>Her light punch reaches further than anyone else's. Use it to keep rivals away, because she has little health.</td>
    <td valign="top"><b>Eden Ash</b>, looking for her brother<br><i>"I asked nicely at every door. This is the last door."</i><br><br>She has more health than most, and her light punch leads straight into a heavy one. She is the easiest to learn.</td>
  </tr>
</table>

Each fighter has a home, and each of them hides something. Choose FIGHTERS in the menu to read their stories.

## Play with friends

<p align="center">
  <img src="web/docs/brawl.gif" width="560" alt="Four fighters brawl in the abandoned hospital, and two of them are knocked out">
</p>

Choose PLAY FRIENDS, then MAKE A ROOM. Enter your name, pick a fighter, and send your friends the link you get. When
everyone is in, you start the fight.

- **Two players** fight a normal match.
- **Three or four players** fight all at once, everyone against everyone. The last one standing wins the round. If you are
  knocked out, you are back in the next round. The first to win two rounds wins the match.

To fight someone you don't know, choose VERSUS. While the game looks for a player, you can warm up against the computer.

**For both, the game has to be on the internet.** The copy you downloaded runs only on your own computer, so
friends elsewhere can't reach it. [Put it online](#put-it-online) explains how to change that. To try both sides yourself,
open the game in two browser windows.

## How it is made

Most 2D games load finished drawings and recorded sounds. Street Champion loads neither, and it uses no game engine. When
the page opens, its code draws every fighter and every stage. Here is the same move at three steps along the way:

<p align="center">
  <img src="web/docs/making.gif" width="872" alt="Lola's kick, Vera's staff and Magnus's fists, each shown three times side by side: as joints and bones, as plain shapes, and as finished pixels in the game">
</p>

- **The pose** is where the joints of the body are at this moment. The blue points are hair and clothes. They hang like
  small weights on chains, so they swing by themselves when the fighter moves.
- **The shapes** are the body, hair and clothes built around those points.
- **The game** is what you see: the same shapes with light, shadow and outlines, in pixels.

The code for all eight fighters, their homes and the crowds is 412 KB. The animation at the top of this page is over 13
times that size. The music and all the sounds are another 22 KB, played by a small synthesizer, which is also code.

### What counts as a hit

<p align="center">
  <img src="web/docs/boxes.gif" width="560" alt="A fight with boxes drawn over the fighters, blue where they can be hit and red where an attack lands">
</p>

The game decides hits with invisible boxes. Blue is where a fighter can be hit, and red is where an attack lands. When red
touches a rival's blue, the attack hits, unless it is blocked. To see the boxes yourself, pause a PRACTICE match and turn
on SHOW BOXES.

### How an online match stays fair

The server decides what really happens in a match. Waiting for its answer would make every button feel slow, so your
browser doesn't wait. It runs the same rules as the server and shows your move at once. If the server saw something
different, your browser goes back a few moments and corrects the picture. Players call this rollback.

This works because the same start and the same buttons always lead to exactly the same fight. The rules are one
[Go package](internal/sim), which the server runs directly and the browser runs as WebAssembly. Both work through the
fight in 60 small steps a second and keep comparing results.

The server is light, too. One core of a 2.1 GHz Xeon processor has run 320 matches at the same time and skipped fewer
than one step in 7,000. You can measure your own machine with [`loadtest.sh`](scripts/loadtest.sh).

### Where to find things in the code

| To read about            | Open                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------- |
| Fighters and stages      | [`web/js/art`](web/js/art)                                                            |
| Sound and music          | [`synth.js`](web/js/synth.js) and [`music.js`](web/js/music.js)                       |
| The computer's fighter   | [`bot.js`](web/js/bot.js)                                                             |
| The rules of the fight   | [`internal/sim`](internal/sim)                                                        |
| An online match          | [`session.js`](web/js/session.js) in the browser, [`room.go`](internal/room/room.go) on the server |

## Change the game

Want Magnus to walk faster, or Lola to kick harder? Every speed, hit box and damage value is a number in
[`internal/gamedata/data`](internal/gamedata/data), with one file for each fighter. Two files have older names: Vera is
`ossa_vane.json`, and Magnus is `brug_tallow.json`.

You need [Go](https://go.dev) 1.27.5 or newer. On Windows, run these commands in Git Bash. Change a number, open a
terminal in the main folder of the game, and run:

```sh
web/build.sh            # build the game with your change
node web/play.mjs       # play it
```

If your change would allow a combo that never ends, the game refuses to start and tells you which move is to blame.

To run the tests:

```sh
go test ./...           # the server and the rules
cd web && npm test      # the browser side
```

After you change a number, some Go tests will fail. That is expected: they compare the fight with a recording of the
original.

## Put it online

The whole game, page and server together, fits in one Docker container.

**Try it on your own computer.** Install [Docker](https://docs.docker.com/get-docker/), run these two commands in the
main folder of the game, and open http://localhost:8080.

```sh
docker build -t street-champion .
docker run -p 8080:8080 -e DUEL_ALLOWED_ORIGINS=http://localhost:8080 street-champion
```

**On your own Ubuntu server.** You need a domain name that points to the server. Run this there, with your own address
in the last line. The script installs Docker, sets up HTTPS and starts the game.

```sh
git clone https://github.com/aryanap07/Street-Champion
cd Street-Champion
sudo scripts/host.sh play.example.com
```

To update later, run `git pull` in that folder, and then the last line again.

**On a hosting service that runs containers.** Give it this repository, and check four things:

1. Set `DUEL_ALLOWED_ORIGINS` to the full address of your site, such as `https://play.example.com`. The server doesn't
   start without it.
2. The game listens on port 8080. If the service sets a `PORT` variable, the game uses that one.
3. Run only one copy (one "instance"). Players can only meet others on the same copy.
4. If your site is behind Cloudflare, also set `DUEL_TRUSTED_PROXIES=private,cloudflare`. Otherwise the server takes many
   players for one visitor and turns some away.

All other settings are in [`config.go`](internal/config/config.go).

## Author

Made by Aryan Patel. The tech stack, game design and physics are my ideas. I used AI to build the game.

Found a bug, or have an idea? [Tell me here](https://github.com/aryanap07/Street-Champion/issues).

## License

Street Champion is free to use, change and share under the [MIT license](LICENSE). The Go runtime and the websocket
library inside it have [their own licenses](web/LICENSES.txt).
