# Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth: real JetBrains shortcuts at a developer
event or ability combos at a fan event, and you leave with a card of your three slowest.

Entry for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game).

**Status (24 December 2026): work in progress.** The shortcut deck and the game engine exist and are
tested. There is no screen to play on yet, and the game has not been played at a real event.

## What exists today

| Part | Where | State |
|---|---|---|
| IDE deck: 59 macOS and 64 Windows/Linux prompts | `src/decks/ide.generated.ts` | Generated, tested |
| Deck generator | `tools/` | Reads JetBrains' own keymap files; nothing is typed by hand |
| Round engine: prompts, hints, lives, streaks, scoring | `src/engine/` | Tested, no screen yet |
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
pnpm test        # 44 tests
pnpm deck        # regenerate the deck from the keymap files
pnpm typecheck
```

## Licence

MIT for this project's own code. The keymap files in `vendor/jetbrains-keymaps` are JetBrains' and stay
under Apache 2.0; see the notice in that folder. JetBrains shortcuts and action names are used to teach
them. This project is not made or endorsed by JetBrains or Cloud9.
