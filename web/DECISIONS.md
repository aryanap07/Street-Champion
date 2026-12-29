# Decisions of the browser client

## The brief was incomplete

The brief broke off in the middle of section 1 ("... internal/gamedata/gamedata.go, and internal/").
Sections 2 to 10, among them the acceptance list in section 10, never arrived. The client was built
from the ground rules, which did arrive, and from the contract in this repository. The list below
stands in for section 10. **It cannot show that the real section 10 is met.**

| # | Requirement | Checked by |
|---|---|---|
| 1 | No delivered file changed except by the owner's later request for fairer rules (D-031 in the main DECISIONS.md); other new Go code only in `cmd/wasm`, `cmd/webtools` | hashes of all 87 files taken before the work |
| 2 | The browser computes the same match as the server | `sim.test` (6 matches, every frame's checksum), `play.test`, `match.test` |
| 3 | A complete match between two browsers through the real server, page driven by keys | `play.test` |
| 4 | Lost connection and page reload return to the match; refusals are explained | `reconnect.test`, `play.test` |
| 5 | Token only in the reattach hello; cleared at the end | `reconnect.test`, `play.test`, `client.test` |
| 6 | No external request, asset or font | `play.test`, `client.test`, the page's content policy |
| 7 | All text can be drawn; all poses and screens draw | `client.test` |
| 8 | 60 ticks a second in Chromium | `play.test` |
| 9 | Gamepad, hidden tab, blocked storage, no WebGL, no audio device, broken server | `edge.test`, `robust.test` |
| 10 | Random play finds no error and no way to get stuck | `monkey.test`: 75 minutes of play in fast motion |
| 11 | Both seats cut, seat opened twice, leaving, server restart, clocks that drift | `rare.test` |
| 12 | Every attack is drawn as far as it reaches | `client.test` |
| 13 | Starts without Go and with its ports taken | `launch.test` |
| 14 | Damage, health, clock, rounds and score follow the written rules; bars and hit counter agree | `score.test`, a referee independent of the rules' code |
| 15 | Only the two fighters, with names, blurbs and moves from the data files | `sim.test` compares the copies byte for byte |

## Contract and network

- **The rules run as WebAssembly built from `internal/sim`.** Rewriting them in JavaScript would be
  about 4 MB smaller, but every later change would have to be made twice and could drift.
- **Confirmed and shown state are separate.** The confirmed state uses only inputs the server
  echoed, and only its checksums are reported. The shown state runs up to 7 frames ahead with the
  player's own inputs and is rebuilt every frame. Beyond about 100 ms of round trip the delay is felt.
- **The end of a round is never guessed**, so a K.O. appears one round trip late but is never taken back.
- **Two of the same fighter are numbered** (OSSA VANE 1, OSSA VANE 2), like their seats, besides their other colours.
- **At time up the shares of health are shown** as percentages, with as many decimals as it takes to
  tell them apart, because they decide the round. A round with equal shares says DRAW and is repeated.
- **Health bars show only what the server has counted**, a round trip after the spark. Before, about one
  blow in a hundred was shown as damage online and then given back, because it had been blocked.
- **Input lead also covers the page's own pauses**, up to the server's limit. Measured on a machine
  that stalled for 80 ms at a time: late inputs fell from up to 235 in 20 s to 2 in 13 s, together
  with the next point. Cost: up to 50 ms more input lead on a stalling machine, mostly hidden by prediction.
- **The frame in the server's ping reply limits the aim.** A page that draws slowly also reads replies
  late and took that for distance: on software graphics it aimed up to 9 frames ahead, and the server
  refused 200 to 900 inputs in 24 s as too early. Now none. Cost: two pings a second instead of one.
- **The tube lowers its resolution when drawing is slow**, and stops trying if that does not help.
  A soft picture is better than late inputs. It is not saved; each visit measures again.
- **A worker's timer keeps hidden tabs alive**, because browsers pause animation frames there.
- **Reconnecting** starts after 250 ms, repeats each second and gives up after 32 s; the server keeps
  an abandoned room for 30 s. Being away over 10 s costs the round, and the screen counts down.
- **After a reload the seat is taken back before anything is drawn.** Waiting for pictures and sound
  first could use up the 10 s and cost the round.
- **A match that starts while the tab is hidden** rings a bell and changes the tab's title.
- **The token** is in sessionStorage only while a match runs, tied to the server address that issued it.
  A protocol error is swallowed without printing the message, since that message may hold the token.
- **`?server=` works only on localhost**, and only for a server on localhost. A link must not be able
  to send players to a stranger's server.
- **`window.game` exists only on localhost**, for the browser test.

## Things that would need a server change, worked around

- The server serves no files: a separate web server and `DUEL_ALLOWED_ORIGINS` are needed.
- An online match starts at once, with 60 frames of intro: the versus card is under a second long.
- The page cannot tell "server down", "too many connections from your address" and "origin not
  allowed" apart, because browsers hide the reason. One message names all three.
- The rules have no freeze on impact. The client holds the two poses for 3 to 6 frames and flashes
  the target; positions and timing stay the server's.
- Fighters can be further apart (arena 800) than the screen is wide (384). The camera stays with the
  player's own fighter and an arrow points to the other one.
- There is no rematch in the protocol: after an online match, start joins the queue again.

## The computer opponent

- It sees the same state as a player and reacts after 7 to 24 frames, by level.
- **It cannot be beaten by one button.** Before, a player who only walked forward and jabbed with Ossa
  won every match, on MASTER too. Now it guards more after each hit taken, hits back after a block,
  lets someone who swings all the time come to it, and jumps over heavy moves that outreach it.
  MASTER loses at most 9 of 100 matches to such play, HARD at most about 40; EASY still loses most, for beginners.
- Punches come first: they are 49 to 74 of 100 attacks, kicks and throws are for variety.
- The move data favours Ossa: faster, longer reach, quicker attacks. A bot that plays both alike wins
  96 of 100 matches with her. So Brug pauses less and throws more on the higher levels, and Ossa
  pauses longer, which brings equal levels to between 42 and 57 of 100. Between two people the
  difference in the data remains; the client must not change it.

## Look and sound

- **384x224, at most 1024 colours from 32768, 15 colours per sprite palette, two palettes per
  fighter**, shadows as mesh instead of transparency, a floor that scrolls line by line: what boards
  of the time did.
- **Sprites are built from shapes by code when the page loads** (about a second), then used as fixed
  pictures; nothing is rotated or scaled while playing. Drawing pixels by hand would give finer faces
  and folds, but no image files were allowed to come from outside and code can be corrected.
- **The stage follows from the match's seed**, so both players see the same one.
- **Sound is a small FM synthesiser** rendered in a worker. No speech: an announcer made this way
  would sound poor.
- **The music was never heard by its author.** Tests check levels, lengths, clipping and that melodies
  fit their chords. Someone should listen before release.
- **No large area flashes repeatedly**, since that can harm people with photosensitive epilepsy.
  `flash.test` measures it in fights: at most 2 flashes a second where 3 is the usual limit. An
  earlier version reached 6.5 after a knockout, because a dark mesh over the dithered scenery flickered
  as the camera moved; the scenery is now darkened through its palette. Not a certification.
- **A limiter ends the sound path.** Blows over loud music added up to twice full scale and clipped.
- **Flashes and shaking can be switched off** and are off for people who ask their system for less motion.

## Starting it

- **The folder holds ready-made servers** for five systems (42 MB, about 17 MB zipped), so that playing
  needs Node only. They are built by `build.sh` from the unchanged `cmd/server` and are not signed:
  macOS and Windows may warn or refuse. The Windows and Mac programs were built but never run here.
- **`play.mjs` takes other ports** if 8000, 8080 or 9090 are in use, and offers practice if no server runs.

## Left out

- Touch controls: six actions and diagonals do not fit a phone well enough for this game.
- Two players at one keyboard: the brief's focus is online, and keyboards drop some key combinations.
- Safari itself was not available. Chromium, Firefox 153 and WebKitGTK 2.52, which shares Safari's
  engine, were tested; the last two played a whole match against each other without a difference.
- Key names on screen are those of a US keyboard. On other layouts the keys sit in the same places
  but may be labelled differently; SET KEYS works everywhere.
- Real gamepads were not available; the pad code is tested with simulated ones.

## Publishing

- **MIT licence, on behalf of "The Street Champion authors".** The owner publishes the game as open source and
  named no licence; this one is short and asks least. Cost: others may sell changed, closed versions.
- **`.gitattributes` keeps every file byte for byte.** Git on Windows otherwise changes line endings, which
  changes the hash of the game data, and a server built there would refuse the shipped `sim.wasm`.
- These two files and the first lines of the README are outside `web/`, because GitHub reads them only there.
