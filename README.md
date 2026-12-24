# Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth: real JetBrains shortcuts at a developer
event or ability combos at a fan event, and you leave with a card of your three slowest.

Entry for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game).

**Status (24 December 2026): work in progress.** One deck (IDE shortcuts) can be played from start to
finish in a browser: start screen, callsign, 60-second round, result with the three shortcuts to learn,
and today's scores kept on the machine. A second window (`board.html`) shows today's scores, who is
playing now and how many have played; it gets its updates from the game window inside the browser, so it
needs no server and no network. Not built yet: the staff panel, the take-home card with a QR code, and
the Arena deck. The game has not been played at a real event.

## What exists today

| Part | Where | State |
|---|---|---|
| IDE deck: 59 macOS and 64 Windows/Linux prompts | `src/decks/ide.generated.ts` | Generated, tested |
| Deck generator | `tools/` | Reads JetBrains' own keymap files; nothing is typed by hand |
| Round engine: prompts, hints, lives, streaks, scoring | `src/engine/` | Tested |
| Play screen with an on-screen keyboard that lights the answer | `src/main.ts`, `src/ui/` | Works; checked by hand in Chromium |
| Board for a second screen: today's scores, now playing, player counts | `board.html`, `src/board.ts`, `src/live.ts` | Works; checked by hand with two tabs in Chromium |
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
pnpm test        # 56 tests
pnpm deck        # regenerate the deck from the keymap files
pnpm typecheck
```

Settings for a machine go in the address: `?keymap=mac` or `win`, `?seconds=60`, `?lives=3` (0 turns
lives off), `?fkeys=0` to leave out F-key shortcuts, `?nav=1` if the keyboard has Delete/Home/End keys,
`?mute=1`.

## Licence

MIT for this project's own code. The keymap files in `vendor/jetbrains-keymaps` are JetBrains' and stay
under Apache 2.0; see the notice in that folder. JetBrains shortcuts and action names are used to teach
them. This project is not made or endorsed by JetBrains or Cloud9.
