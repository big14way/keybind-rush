# Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth: real JetBrains shortcuts at a developer
event or ability combos at a fan event, and you leave with a card of your three slowest.

Entry for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game).

**Play it: https://keybindrush.vercel.app** (the Arena deck: https://keybindrush.vercel.app/?deck=arena).
Leave the start screen alone for nine seconds and a demo plays.

**Status (24 December 2026): work in progress.** Both decks can be played from start to finish in a
browser. The game has not been played at a real event, and nobody outside the project has tried it yet.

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

Not done yet: an unattended run over real hours, a Windows machine with a real keyboard (Windows was
measured with key events sent by software), and any measurement on Linux.

## What exists today

| Part | Where | State |
|---|---|---|
| IDE deck: 59 macOS and 64 Windows/Linux prompts | `src/decks/ide.generated.ts` | Generated, tested |
| Deck generator | `tools/` | Reads JetBrains' own keymap files; nothing is typed by hand |
| Arena deck: 8 abilities, 30 combos | `src/decks/arena.ts` | Tested; names are our own |
| Round engine: prompts, hints, lives, streaks, scoring, key sequences. Presses are ignored for a moment after a prompt times out and after a wrong key, so a late answer or a mistaken combo costs one life at most | `src/engine/` | Tested |
| Play screen with an on-screen keyboard that lights the answer | `src/main.ts`, `src/ui/` | Works; checked by hand in Chromium |
| A small editor beside each IDE prompt that shows what the last correct answer does (a line duplicated, a rename, a breakpoint, a search box) | `src/editor-effects.ts`, `src/ui/editor.ts` | 22 effects, each tested; checked by hand in Chromium. Left out on upright screens under 800 px tall |
| A title for the round on the result screen, from answers given from memory only | `src/rank.ts`, `src/main.ts` | Tested; checked by hand in Chromium |
| A drill after the round: the player's slowest prompts (up to three) once each, with no clock, score or lives; the result is saved with the score and is in the CSV (`drill_asked`, `drill_before`, `drill_from_memory`), and the staff page adds up the day's drills in one sentence. Staff can turn it off | `src/engine/round.ts` (once mode), `src/store.ts`, `src/drill-stats.ts`, `src/main.ts` | Tested; one scripted run each in Chromium with keys and with taps in a phone-sized frame. Not yet played by a person |
| Prompt counts: for each day and deck, how often each prompt was met, answered from memory, answered with the hint or skipped. The board names the day's least known prompt once it has been met five times, the staff page lists five and downloads the counts as CSV | `src/tally.ts`, `src/board.ts`, `src/staff.ts`, `src/main.ts` | Tested; one scripted round in Chromium wrote its counts, and the board and staff lines were checked there with counts typed in by hand |
| Practice from the take-home card: the card's prompts asked once each, no score, nothing saved | `src/practice.ts`, `src/card.ts`, `src/main.ts` | Tested; one scripted run each in Chromium with keys and with taps in a phone-sized frame, from the card's own button |
| Demo on an idle start screen: a bot plays through the same engine | `src/main.ts` | Works; checked by hand in Chromium |
| Touch mode for phones and tablets | `src/main.ts`, `src/choices.ts` | Works in a phone-sized frame in Chromium with scripted taps, and on one real phone (an iPhone 17, played by the builder on 24 December 2026) |
| Board for a second screen: today's scores, now playing, player counts | `board.html`, `src/board.ts`, `src/live.ts` | Works; checked by hand with two tabs in Chromium |
| Staff page: setup, CSV download, closing the board, keyboard check | `staff.html`, `src/staff.ts`, `src/settings.ts`, `src/store.ts` | Works; checked by hand in Chromium. The keyboard check was tried with scripted key presses only |
| QR codes, read back in tests by a separate QR reader | `src/ui/qr.ts`, `tests/qr.test.ts` | Tested; scanned off a laptop screen with an iPhone camera on 24 December 2026 |
| Take-home card page and its link format | `card.html`, `src/card.ts`, `src/card-link.ts` | Works on the public address; opened on an iPhone from the QR code on 24 December 2026 |
| Soak test: 1,000 rounds per deck by a bot, 0 errors, element count flat (never above 109), memory estimate not growing | `/?soak=1000`, `data/soak/` | Run on 24 December 2026 on macOS; a fast clock, not real hours |
| Works offline after one visit; installable | `src/offline-worker.js`, `vite.config.ts`, `public/` | Checked on 24 December 2026 in Chromium: opened one page from a local server, stopped the server, then loaded and used all four pages |
| Fullscreen asks for Keyboard Lock, so a stray "close tab" reaches the game instead of closing it | `src/main.ts`, `src/platform.ts` | Unit-tested against a stand-in. The game's own Fullscreen button has not been pressed in Chrome or Edge; a test page that makes the same two calls was measured on Windows (below): close tab, new window and the rest reached it in fullscreen, with Keyboard Lock and without. Not measured on macOS, where the test machine's browser has no Keyboard Lock and the game asks before closing during a round |
| Key-delivery table for macOS | `data/delivery/macos-chromium.json` | 77 combinations measured |
| Key-delivery tables for Windows, Chrome and Edge: plain tab, fullscreen, fullscreen with Keyboard Lock | `data/delivery/windows-*.json`, `tools/delivery/measure.py`, `.github/workflows/key-delivery.yml` | All 71 of the deck's Windows shortcuts measured in each browser and each mode on 24 December 2026. A test fails if the deck asks for a Windows shortcut that was not measured as delivered where the game offers it |

## Where the shortcuts come from

Every prompt and its answer are read from the default keymap files of the IntelliJ Platform
(`$default.xml` and `Mac OS X 10.5+.xml`, Apache 2.0, copied unchanged into `vendor/jetbrains-keymaps`).
`deck/ide.actions.json` lists which actions the deck may use; it holds no shortcuts. A test fails if
any answer in the deck differs from the keymap files.

## Which shortcuts a browser lets a page see

A web page does not receive every key press: the browser and the operating system keep some.
On 24 December 2026, 77 macOS shortcut combinations were sent as real key presses to a page in a
plain Chromium tab. 71 reached the page. The six that did not:

| Shortcut | Who took it |
|---|---|
| Cmd+E | a browser extension on the test machine |
| Ctrl+Tab, Ctrl+Shift+Tab, Cmd+Opt+Left, Cmd+Opt+Right | the browser (tab switching) |
| Opt+Space | macOS |

The macOS deck uses only shortcuts that were measured as delivered. Shortcuts Chromium reserves in
an ordinary tab (close tab, new tab, new window and the like) are marked so the game offers them only
in an app window or fullscreen, where Chromium's source says they are handed to the page.
The same day, all 71 single-press shortcuts that the deck's actions have in the Windows keymap were
sent to a plain tab on Windows Server 2025 (a GitHub-hosted machine), once in Chrome 159 and once in
Edge 159. The key events were sent by Windows' own input call (`SendInput`), not typed on a keyboard.
67 reached the page in each browser. The four that did not are the same in both:

| Shortcut | What was seen | The browser's own use of it |
|---|---|---|
| Ctrl+N, Ctrl+Shift+N | the page got nothing | new window, new private window |
| Ctrl+W, Ctrl+Shift+W | the page got nothing | close tab, close window |

A second run the same day gave the same four. Then the page was put in fullscreen the way the
game's Fullscreen button does it (`requestFullscreen` from a click), once with Keyboard Lock and
once without: all 71 reached the page in both browsers, those four included, and the page stayed in
fullscreen. So on Windows the game's fullscreen is enough for the five prompts it holds back from an
ordinary tab; Keyboard Lock was not needed for any shortcut in the deck.

The Windows deck now asks in an ordinary tab only for shortcuts measured as delivered in both
browsers. Shortcuts Chromium reserves stay marked for an app window or fullscreen (an installed app
window was not measured) even where one was
measured as delivered: Ctrl+Shift+T (reopen closed tab) reached the page only because the newly
opened test browser had no closed tab. Three Windows shortcuts are left out for reasons a
measurement cannot settle (Alt+Insert: many keyboards have no Insert key; Ctrl+Alt+Left and
Ctrl+Alt+Right: some graphics drivers rotate the display). The deck did not change: every prompt it
already had was measured as delivered. Linux shares the keymap and has not been measured.

To repeat the Windows measurement, start the "Key delivery on Windows" workflow on GitHub; it prints
all six tables. What it does not cover: a physical keyboard, a laptop's Fn layer, and programs on a
booth machine that take shortcuts for themselves, which is what the staff page's keyboard check is for.

## Run it

Needs Node 22.18 or newer and pnpm.

```sh
pnpm install
pnpm dev         # play at the address it prints
pnpm test        # 261 tests
pnpm deck        # regenerate the deck from the keymap files
pnpm typecheck
```

Settings for a machine are saved on the staff page. The address can override them for one visit:
`?deck=ide` or `arena`, `?keymap=mac` or `win`, `?seconds=60`, `?lives=3` (0 turns lives off), `?fkeys=0` to leave out F-key
shortcuts, `?nav=1` if the keyboard has Delete/Home/End keys, `?mute=1`, `?drill=0` for no drill after the round, `?touch=1` to try the phone version on a computer. `?soak=300` runs the soak test with that many rounds and shows a report at the end.

## JetBrains tools used so far

- **WebStorm**: the project is a WebStorm project. `.idea/runConfigurations/` holds shared run
  configurations for the dev server, the build, the deck generator, the type check, all tests, and
  debugging in the browser. "All Tests" is run from WebStorm's run widget.
- **JetBrains Air** (inside WebStorm): Junie's sessions show up in its Agent Sessions panel. Since
  task 7, a task's changes are left uncommitted and gone through in Air's Code Review in WebStorm
  before they are committed.
- **Junie** (JetBrains' coding agent, command line, free Lite plan): given fourteen tasks so far: the
  score export, the take-home card link, key sequences in the round engine, picking the four tap
  options for a phone, what the small editor shows for each action, the tests for the platform
  module, the title a round earns, the round engine's once mode for the drill, saving a drill's
  result with the score, the day's drill summary, the per-prompt counts, the pauses after a
  timed-out prompt and a wrong key, the practise link from the card, and the deck builder's use
  of the Windows tables. Each prompt, what Junie changed and what was checked afterwards is
  in `docs/junie-tasks.md`, and each has its own commit. Junie reads its rules from `.junie/AGENTS.md`.
- The rest of the code so far was written with Claude Code.

## Licence

MIT for this project's own code. The keymap files in `vendor/jetbrains-keymaps` are JetBrains' and stay
under Apache 2.0; see the notice in that folder. JetBrains shortcuts and action names are used to teach
them. This project is not made or endorsed by JetBrains or Cloud9.
