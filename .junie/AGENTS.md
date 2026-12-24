# Guidelines for coding agents working on Keybind Rush

Keybind Rush is a 60-second hotkey drill for an event booth. It is a static web app: TypeScript, Vite,
DOM and SVG, no game engine and no runtime dependencies unless one is agreed first.

## Rules that must hold

- **Never type a shortcut or an IDE action name by hand.** They come from the keymap files in
  `vendor/jetbrains-keymaps` through `tools/gen-deck.ts`. To add a prompt, add its action id to
  `deck/ide.actions.json` and run `pnpm deck`. Do not edit `src/decks/ide.generated.ts`.
- **Do not change anything in `vendor/`.** Those files are unmodified copies under Apache 2.0.
- **The engine has no timers and reads no clock.** `src/engine` gets the time as an argument. Keep it
  free of DOM and browser APIs so it runs in tests and in a bot.
- **No names, art or sounds from Riot Games, VALORANT or League of Legends.** Ability names in the
  Arena deck are original.
- **No GRID data in this repository.**
- **No invented numbers.** A figure in the README or on a screen must come from a test, a measurement
  file in `data/`, or the keymap files.
- The game must work offline once loaded and must reset cleanly between players.

## How to work

- Run `pnpm test` and `pnpm typecheck` before saying a task is done. Both must pass.
- Add or update a test in `tests/` for every behaviour you change.
- Match the code around you: named exports, no default exports, no classes where a function will do,
  comments only where the reason is not obvious from the code.
- Type-only syntax that Node cannot strip (enums, namespaces, parameter properties) is not allowed;
  `tools/` runs directly under Node.
- Keep commits small and say only what changed.

## Layout

- `src/engine/`: types, key-press reader, the round (scoring, hints, lives).
- `src/decks/`: the generated IDE deck and the Arena deck.
- `src/ui/`: screens.
- `tools/`: the deck generator.
- `data/delivery/`: measured tables of which shortcuts reach a browser page.
- `tests/`: Vitest tests.
