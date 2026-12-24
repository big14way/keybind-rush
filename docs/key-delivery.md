# Which shortcuts a browser lets a page see

Measured for Keybind Rush on 24 December 2026. The tables are in `data/delivery/`, the rig is
`tools/delivery/measure.py`, and the workflow that runs it is `.github/workflows/key-delivery.yml`.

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

Two more modes were measured the same way. In an app window (the browser's `--app` switch, the kind
of window an installed web app gets) all 71 reached the page in both browsers. And the built game
itself was served as it is, put in fullscreen by a real click on its own Fullscreen button, and sent
the same 71: all arrived in both browsers. The first such run needed a second try for one shortcut:
Shift+F10, the answer to "Run", had opened the browser's context menu on a screen outside a round,
and the menu swallowed the next key. The game now refuses the browser's context menu; in the run
after that change every shortcut arrived on the first try.

Linux uses the same keymap. Chrome 159 on Linux (a GitHub-hosted Ubuntu machine, a virtual display,
keys sent through X11, a window manager set to take no shortcuts) gave the same picture with one
difference: Ctrl+Alt+F7 (Show Usages) never reached the page in any mode. Ctrl+Alt with a function
key switches consoles on Linux, and the page got only Ctrl and Alt. The game leaves that prompt out
on Linux. In a plain tab 66 of 71 arrived (the browser's four, and Ctrl+Alt+F7); in fullscreen, in
an app window and with the game itself in fullscreen, 70 of 71. A desktop such as GNOME or KDE keeps
further shortcuts for itself; none was measured.

The Windows deck now asks in an ordinary tab only for shortcuts measured as delivered in both
browsers. Shortcuts Chromium reserves stay marked for an app window or fullscreen (an installed app
window was not measured) even where one was
measured as delivered: Ctrl+Shift+T (reopen closed tab) reached the page only because the newly
opened test browser had no closed tab. Three Windows shortcuts are left out for reasons a
measurement cannot settle (Alt+Insert: many keyboards have no Insert key; Ctrl+Alt+Left and
Ctrl+Alt+Right: some graphics drivers rotate the display). The deck did not change: every prompt it
already had was measured as delivered.

To repeat the measurements, start the "Key delivery on Windows" workflow on GitHub (it covers Linux
too); each job prints its table. What they do not cover: a physical keyboard, a laptop's Fn layer, a
full Linux desktop, and programs on a booth machine that take shortcuts for themselves, which is
what the staff page's keyboard check is for.
