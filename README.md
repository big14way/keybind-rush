# Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth: real JetBrains shortcuts at a developer
event or ability combos at a fan event, and you leave with a card of your three slowest.

Entry for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game).

**Status (24 December 2026): work in progress.** One deck (IDE shortcuts) can be played from start to
finish in a browser. Four pages exist:

- the game (`index.html`): start screen, callsign, 60-second round, and a result with the three
  shortcuts to learn, today's best, and up to two QR codes;
- the board (`board.html`) for a second screen: today's scores, who is playing now, how many have
  played. It gets its updates from the game window inside the browser, so it needs no server and no
  network;
- the staff page (`staff.html`): machine setup, score download as CSV, closing the day's board,
  deleting scores, and a keyboard check that leaves out any shortcut this machine swallows;
- the take-home card (`card.html`): opened on a phone from the QR code, it shows the player's three
  shortcuts for either keymap and stores nothing.

Not built yet: the Arena deck, the attract-mode demo, and a public deployment (without one the
take-home QR code has no address to point at). The game has not been played at a real event.

## What exists today

| Part | Where | State |
|---|---|---|
| IDE deck: 59 macOS and 64 Windows/Linux prompts | `src/decks/ide.generated.ts` | Generated, tested |
| Deck generator | `tools/` | Reads JetBrains' own keymap files; nothing is typed by hand |
| Round engine: prompts, hints, lives, streaks, scoring | `src/engine/` | Tested |
| Play screen with an on-screen keyboard that lights the answer | `src/main.ts`, `src/ui/` | Works; checked by hand in Chromium |
| Board for a second screen: today's scores, now playing, player counts | `board.html`, `src/board.ts`, `src/live.ts` | Works; checked by hand with two tabs in Chromium |
| Staff page: setup, CSV download, closing the board, keyboard check | `staff.html`, `src/staff.ts`, `src/settings.ts`, `src/store.ts` | Works; checked by hand in Chromium. The keyboard check was tried with scripted key presses only |
| QR codes, read back in tests by a separate QR reader | `src/ui/qr.ts`, `tests/qr.test.ts` | Tested; not yet scanned with a phone |
| Take-home card page and its link format | `card.html`, `src/card.ts`, `src/card-link.ts` | Works locally; needs a public deployment to be reachable from a phone |
| Key-delivery table for macOS | `data/delivery/macos-chromium.json` | 77 combinations measured |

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
The Windows/Linux deck follows the same Chromium rule but has **not** been measured on a real machine yet.

## Run it

Needs Node 22.18 or newer and pnpm.

```sh
pnpm install
pnpm dev         # play at the address it prints
pnpm test        # 98 tests
pnpm deck        # regenerate the deck from the keymap files
pnpm typecheck
```

Settings for a machine are saved on the staff page. The address can override them for one visit:
`?keymap=mac` or `win`, `?seconds=60`, `?lives=3` (0 turns lives off), `?fkeys=0` to leave out F-key
shortcuts, `?nav=1` if the keyboard has Delete/Home/End keys, `?mute=1`.

## JetBrains tools used so far

- **WebStorm**: the project is a WebStorm project. `.idea/runConfigurations/` holds shared run
  configurations for the dev server, the build, the deck generator, the type check, all tests, and
  debugging in the browser.
- **Junie** (JetBrains' coding agent, command line, free Lite plan): given two tasks so far, the score
  export and the take-home card link. Each prompt, what Junie changed and what was checked afterwards is
  in `docs/junie-tasks.md`, and each has its own commit. Junie reads its rules from `.junie/AGENTS.md`.
- The rest of the code so far was written with Claude Code.

## Licence

MIT for this project's own code. The keymap files in `vendor/jetbrains-keymaps` are JetBrains' and stay
under Apache 2.0; see the notice in that folder. JetBrains shortcuts and action names are used to teach
them. This project is not made or endorsed by JetBrains or Cloud9.
