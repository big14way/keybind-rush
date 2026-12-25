# Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth: real JetBrains shortcuts at a developer
event or ability combos at a fan event, and you leave with a card of your three slowest.

Entry for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game).

**Play it: https://keybindrush.vercel.app** (the Arena deck: https://keybindrush.vercel.app/?deck=arena).
Leave the start screen alone for nine seconds and a demo plays. Nothing to install, no account.

**Demo video (2 min 28 s): https://youtu.be/0RhWUy-MZBg**

![A shortened round of Keybind Rush: prompts, the keys lighting up as a hint, a wrong key, and the result](docs/screens/round.gif)

A shortened round (20 seconds instead of 60), recorded from the game: the first prompt is shown
with its answer, one later answer waits for the hint, one key is wrong, and the result names the
three prompts to learn.

**No tutorial.** An action's name appears ("Find in Files") and you press its shortcut. The first
prompt of a round comes with its keys already lit on the on-screen keyboard, and a wrong key on it
costs nothing: one press and a visitor knows how the game works. From the second prompt on the
answer is from memory, and if you do not know it the keys light up after two seconds and pressing
them still scores. So a visitor who knows no shortcuts finishes a round. The first three prompts
of every round need two keys at most, and for a general crowd staff can keep the whole round that
way (Level, on the staff page, or `?level=simple` in the address).

**Why a card.** JetBrains publishes its default keymap as a reference card, and its IDEs open it
from the Help menu. Keybind Rush is that card played as a game: every answer is read from the same keymap,
and after sixty seconds the visitor takes home, on their phone, the three lines of it their hands
were slowest on, with a button to practise them.

## For judges

| What the brief and the criteria ask | Where to look |
|---|---|
| A complete playable loop: start, play, clear ending | The live link: any key, a callsign, 60 seconds, a result with a score, a round title and the three prompts to learn |
| A session under 3 minutes | A round is 60 seconds, with a callsign before it and a result after it |
| Simple controls, no tutorial | "No tutorial" above. Every round opens on two-key shortcuts, and a staff setting keeps the whole round to two keys. The Arena deck uses eight single keys; on a phone every answer is a tap |
| Booth-ready: resets cleanly, stays responsive during sustained use | "Real-speed run" in the table below: two hours of play with real key presses, 103 rounds, 0 page errors. A result left alone goes back to the start screen and the demo |
| A useful gamer skill | Hotkey recall and combo execution under a clock, on a developer's real tool |
| A local live leaderboard on a second monitor, without Wi-Fi | `board.html` in a second window; "Without a network" below |
| Use of JetBrains tools | "JetBrains tools used" below, [`docs/junie-tasks.md`](docs/junie-tasks.md) (every Junie prompt, word for word) and [`docs/workflow-story.md`](docs/workflow-story.md) |
| Potential impact | The game is the sponsor's product: every prompt is read from JetBrains' own keymap files. For leads, staff paste a sign-up link on the staff page and every result screen shows it as a QR code beside the take-home card's. The staff page downloads the day's scores as CSV and the board names the shortcut the day's visitors knew least |

## JetBrains tools used

- **WebStorm**: the project is a WebStorm project. `.idea/runConfigurations/` holds shared run
  configurations for the dev server, the build, the deck generator, the type check, all tests, and
  debugging in the browser. "All Tests" is run from WebStorm's run widget.
- **JetBrains Air** (inside WebStorm): Junie's sessions show up in its Agent Sessions panel. Since
  task 7, a task's changes are left uncommitted and gone through in Air's Code Review in WebStorm
  before they are committed.
- **Junie** (JetBrains' coding agent, command line, free Lite plan): given twenty tasks: the
  score export, the take-home card link, key sequences in the round engine, picking the four tap
  options for a phone, what the small editor shows for each action, the tests for the platform
  module, the title a round earns, the round engine's once mode for the drill, saving a drill's
  result with the score, the day's drill summary, the per-prompt counts, the pauses after a
  timed-out prompt and a wrong key, the practise link from the card, the deck builder's use
  of the Windows tables, the first prompt that is shown with its answer, the score to beat
  that staff can put up, the check that keeps rude callsigns off the board, the warm-up
  with its two-key level, the module that works out which letter each key types, and the
  round's way of holding a prompt back until the keyboard is known. Each prompt, what Junie changed and what was checked afterwards is
  in `docs/junie-tasks.md`, and each has its own commit. Junie reads its rules from `.junie/AGENTS.md`.
- The rest of the code was written with Claude Code.

![WebStorm with Air's Code Review open on a change Junie made to the round engine](docs/screens/webstorm-code-review.png)

Air's Code Review in WebStorm, open on Junie's change to `src/engine/round.ts` for task 18 before
it was committed.

How the two agents and the IDE were used together, and where that went wrong, is in
[`docs/workflow-story.md`](docs/workflow-story.md).

## Status on 25 December 2026

Both decks can be played from start to finish in a browser. The builder has played it on a Mac and
on an iPhone, and a script has played it at real speed for two hours. It has not been at a real
event, and nobody outside the project has played it yet.

## What the game is

| The first prompt, shown with its answer | The result | The board on a second screen |
|---|---|---|
| ![Play screen saying Start here, with the keys of Find in Files lit](docs/screens/play-first.png) | ![Result screen with a score and three prompts to learn](docs/screens/result.png) | ![Today's board with one score](docs/screens/board.png) |

- **IDE deck**, for a developer event: an action's name appears and you press its real JetBrains
  shortcut.
- **Arena deck**, for a fan event: a made-up kit of eight abilities on Q W E R D F 1 Space, and combos of
  two to four abilities to press in order. The kit is shown on the start screen and during the
  countdown. Every ability and combo name is our own.

**On a phone or tablet** there is no keyboard, so answers are tapped: the IDE deck shows four shortcuts
and you pick the right one, and the Arena deck gets a pad of its eight keys. It is the same round engine,
scoring and result. The booth version, with a real keyboard, is the one the game is designed for.

Four pages:

- the game (`index.html`): start screen, callsign, 60-second round, and a result with the three
  prompts to learn, today's best, and up to two QR codes. From the result, Space starts a drill: the
  same three prompts once each, with no score, and then how many came from memory this time;
- the board (`board.html`) for a second screen: today's scores, who is playing now, how many have
  played. It gets its updates from the game window inside the browser, so it needs no server and no
  network;
- the staff page (`staff.html`): deck, machine setup, score download as CSV, closing the day's board,
  deleting scores, and a keyboard check that leaves out any shortcut this machine swallows;
- the take-home card (`card.html`): opened on a phone from the QR code, it shows the player's three
  prompts and stores nothing. Its "Practise these three" button opens the game on those three
  prompts, once each, tapped on a phone or typed on a computer; nothing is saved.

**Without a network.** Open any one of the four pages once while online and the browser keeps all of
them: after that the game, the board and the staff page load and run with the cable out, and scores
stay on the machine. On a phone the game can be added to the home screen and opens like an app.

Not done yet: a full booth day (the longest run so far is two hours at real speed), and a Windows or
Linux machine with a physical keyboard and a full desktop (both were measured with key events sent
by software).

## What exists today

| Part | Where | State |
|---|---|---|
| IDE deck: 59 macOS and 64 Windows/Linux prompts | `src/decks/ide.generated.ts` | Generated, tested |
| Deck generator | `tools/` | Reads JetBrains' own keymap files; nothing is typed by hand |
| Arena deck: 8 abilities, 30 combos | `src/decks/arena.ts` | Tested; names are our own |
| Round engine: prompts, hints, lives, streaks, scoring, key sequences. A visitor's first prompt is shown with its answer, a wrong key on it costs no life, and it is left out of the three to learn and of the day's counts. Presses are ignored for a moment after a prompt times out and after a wrong key, so a late answer or a mistaken combo costs one life at most | `src/engine/` | Tested |
| Play screen with an on-screen keyboard that lights the answer | `src/main.ts`, `src/ui/` | Works; checked by hand in Chromium |
| A small editor beside each IDE prompt that shows what the last correct answer does (a line duplicated, a rename, a breakpoint, a search box) | `src/editor-effects.ts`, `src/ui/editor.ts` | 22 effects, each tested; checked by hand in Chromium. Left out on upright screens under 800 px tall |
| A title for the round on the result screen, from answers given from memory only | `src/rank.ts`, `src/main.ts` | Tested; checked by hand in Chromium |
| A drill after the round: the player's slowest prompts (up to three) once each, with no clock, score or lives; the result is saved with the score and is in the CSV (`drill_asked`, `drill_before`, `drill_from_memory`), and the staff page adds up the day's drills in one sentence. Staff can turn it off | `src/engine/round.ts` (once mode), `src/store.ts`, `src/drill-stats.ts`, `src/main.ts` | Tested; one scripted run each in Chromium with keys and with taps in a phone-sized frame. Not yet played by a person |
| Prompt counts: for each day and deck, how often each prompt was met, answered from memory, answered with the hint or skipped. The board names the day's least known prompt once it has been met five times, the staff page lists five and downloads the counts as CSV | `src/tally.ts`, `src/board.ts`, `src/staff.ts`, `src/main.ts` | Tested; one scripted round in Chromium wrote its counts, and the board and staff lines were checked there with counts typed in by hand |
| Practice from the take-home card: the card's prompts asked once each, no score, nothing saved | `src/practice.ts`, `src/card.ts`, `src/main.ts` | Tested; one scripted run each in Chromium with keys and with taps in a phone-sized frame, from the card's own button |
| Demo on an idle start screen: a bot plays through the same engine | `src/main.ts` | Works; checked by hand in Chromium |
| Touch mode for phones and tablets | `src/main.ts`, `src/choices.ts` | Works in a phone-sized frame in Chromium with scripted taps, and on one real phone (an iPhone 17, played by the builder on 24 December 2026) |
| Board for a second screen: today's scores, now playing, player counts | `board.html`, `src/board.ts`, `src/live.ts` | Works; checked by hand with two tabs in Chromium. The board shows one deck: the one played last since staff saved the setup (so a round started from the Arena link shows up), or the one in its own address (`board.html?deck=arena`); one scripted round on each deck, the board read after each |
| Staff page: setup, CSV download, closing the board, keyboard check | `staff.html`, `src/staff.ts`, `src/settings.ts`, `src/store.ts` | Works; checked by hand in Chromium. The keyboard check was tried with scripted key presses only |
| Callsign check: a rude name (also spelled with digits, spaces or stretched letters) is swapped for a random callsign before it reaches the board; staff can add words of their own | `src/callsign.ts`, `tests/callsign.test.ts`, `src/staff.ts` | Works; 12 tests, and five names typed into the game by a script (a plain name and a number name kept, a rude one, a staff-banned one and an empty one swapped). A short built-in English list: it misses words, and it refuses a few real names that contain one |
| Keyboards that are not US: an answer goes by the letter printed on the key, as in the IDE (on a German keyboard Undo is the key printed Z). The layout comes from the browser where it tells (Chrome, Edge) and is learnt from key presses elsewhere; the on-screen keyboard prints what the keys type; shortcuts on punctuation keys the keyboard has elsewhere are left out, and wait until the layout is known for sure | `src/engine/layout.ts`, `tests/layout.test.ts`, `src/keys.ts`, `src/ui/keyboard.ts`, `src/engine/round.ts` | Works; unit-tested, five real key tables run through the module, and seven rounds of the real game played with key events as US, German and French keyboards send them: 0 wrong presses, and no punctuation shortcut asked on German or French keys. Not tried on a physical German or French keyboard |
| A warm-up and a two-key level: the first three prompts of a round need two keys at most; with Level set to "Two keys at most" every prompt does (34 of the 59 macOS prompts of the IDE deck, 33 of 64 on Windows, 12 of the 30 Arena combos) | `src/engine/simple.ts`, `tests/simple.test.ts`, `src/engine/round.ts`, `src/staff.ts` | Works; unit-tested, the real decks tried over 300 shuffles each, and four scripted rounds in a browser (no prompt over two keys at the two-key level, on both decks). Both levels share one board |
| A score to beat, set by staff: a name and a score shown on the start screen, in the result ("You beat ZED by 150.") and on the board, with a count of who beat it today | `src/target.ts`, `tests/target.test.ts`, `src/staff.ts` | Works; unit-tested, and one scripted round with a target set, looked at on all three screens |
| QR codes, read back in tests by a separate QR reader | `src/ui/qr.ts`, `tests/qr.test.ts` | Tested; scanned off a laptop screen with an iPhone camera on 24 December 2026 |
| Take-home card page and its link format | `card.html`, `src/card.ts`, `src/card-link.ts` | Works on the public address; opened on an iPhone from the QR code on 24 December 2026 |
| Soak test: 1,000 rounds per deck by a bot, 0 errors, element count flat (never above 109), memory estimate not growing | `/?soak=1000`, `data/soak/` | Run on 24 December 2026 on macOS; a fast clock, not real hours |
| Real-speed run: the built game played with real key presses, in fullscreen from its own Fullscreen button, the way a line of visitors would (callsign, full round, sometimes the drill, sometimes walking away until the demo starts) | `tools/delivery/endure.py`, `.github/workflows/endurance.yml`, `data/soak/2026-12-24-real-speed-*.json` | Run on 24 December 2026 on GitHub-hosted machines. Linux, Chrome 159, 2 hours: 103 rounds, 27 drills, 3,219 answers, 0 page errors, never lost the keyboard or left fullscreen, all 103 scores stored; memory in use averaged 1.4 MB over the first twelve minutes and 1.6 MB over the last twelve, 2.2 MB at most; at most 161 page elements. Windows, Chrome 159, 30 minutes: 25 rounds, 7 drills, 775 answers, 0 page errors, 1.9 MB at most. In both, the game took every answer it was sent. After the first prompt of a round began to be shown with its answer, a ten-minute run on Linux the same day: 8 rounds, 270 answers, 0 page errors. After the score to beat and the callsign check were added, thirty minutes on Linux: 27 rounds, 28 names typed, 854 answers, 0 page errors, all 27 scores stored, 1.8 MB at most. After the warm-up, the two-key level and the keyboard-layout handling were added, thirty minutes on Linux again: 27 rounds, 854 answers, 0 page errors, every answer taken, all 27 scores stored, 1.8 MB at most. On the build after that one (punctuation shortcuts waiting for the layout), ten minutes on Linux: 8 rounds, 270 answers, 0 page errors, all 8 scores stored |
| Works offline after one visit; installable | `src/offline-worker.js`, `vite.config.ts`, `public/` | Checked on 24 December 2026 in Chromium: opened one page from a local server, stopped the server, then loaded and used all four pages |
| Fullscreen asks for Keyboard Lock, so a stray "close tab" reaches the game instead of closing it | `src/main.ts`, `src/platform.ts` | Unit-tested against a stand-in. Measured on Windows in Chrome and Edge and on Linux in Chrome (below): the built game was put in fullscreen by a real click on its own Fullscreen button, and close tab, new window and the rest then reached it. Not measured on macOS, where the test machine's browser has no Keyboard Lock and the game asks before closing during a round |
| Key-delivery table for macOS | `data/delivery/macos-chromium.json` | 77 combinations measured |
| Key-delivery tables for Windows (Chrome, Edge) and Linux (Chrome): plain tab, fullscreen, fullscreen with Keyboard Lock, app window, and the game itself in fullscreen | `data/delivery/windows-*.json`, `data/delivery/linux-*.json`, `tools/delivery/measure.py`, `.github/workflows/key-delivery.yml` | All 71 shortcuts of the deck's actions in the Windows/Linux keymap, measured in each browser and mode on 24 December 2026. Tests fail if the deck asks for a shortcut that was not measured as delivered where the game offers it |

## Where the shortcuts come from

Every prompt and its answer are read from the default keymap files of the IntelliJ Platform
(`$default.xml` and `Mac OS X 10.5+.xml`, Apache 2.0, copied unchanged into `vendor/jetbrains-keymaps`).
`deck/ide.actions.json` lists which actions the deck may use; it holds no shortcuts. A test fails if
any answer in the deck differs from the keymap files.

## Which shortcuts a browser lets a page see

A web page does not receive every key press: the browser and the operating system keep some. So each
shortcut in the deck was sent as a real key press and the page's answer written down, on macOS, on
Windows (Chrome and Edge) and on Linux (Chrome), in a plain tab, in fullscreen, in an app window and
with the built game in fullscreen from its own button.

| Where | Plain tab | Game in fullscreen |
|---|---|---|
| macOS, Chromium | 71 of 77 combinations | not measured |
| Windows, Chrome 159 and Edge 159 | 67 of 71 | 71 of 71 |
| Linux, Chrome 159 | 66 of 71 | 70 of 71 |

The deck asks only for shortcuts measured as delivered where the game offers them, and a test fails
if that stops being true. That is why the start screen can show a smaller number than the deck
holds: on a Mac in a plain tab it says 56 shortcuts, because three of the deck's 59 do not reach a
page there. The Windows and Linux keys were sent by software on GitHub-hosted
machines, not typed on a keyboard. Method, the shortcuts that did not arrive and the limits are in
[`docs/key-delivery.md`](docs/key-delivery.md).

## Run it

Needs Node 22.18 or newer and pnpm.

```sh
pnpm install
pnpm dev         # play at the address it prints
pnpm test        # 365 tests
pnpm deck        # regenerate the deck from the keymap files
pnpm typecheck
```

Settings for a machine are saved on the staff page. The address can override them for one visit:
`?deck=ide` or `arena`, `?keymap=mac` or `win`, `?seconds=60`, `?lives=3` (0 turns lives off), `?fkeys=0` to leave out F-key
shortcuts, `?nav=1` if the keyboard has Delete/Home/End keys, `?mute=1`, `?drill=0` for no drill after the round, `?touch=1` to try the phone version on a computer. `?soak=300` runs the soak test with that many rounds and shows a report at the end.

## Licence

MIT for this project's own code. The keymap files in `vendor/jetbrains-keymaps` are JetBrains' and stay
under Apache 2.0; see the notice in that folder. JetBrains shortcuts and action names are used to teach
them. This project is not made or endorsed by JetBrains or Cloud9.
