# Tasks given to Junie

Junie is JetBrains' coding agent. Each entry below is one task it was given from the command line in
this project, the prompt word for word, what it changed, and what was checked afterwards. Junie reads
its rules for this repository from `.junie/AGENTS.md`.

## 1. Score export as CSV (24 December 2026)

- Session: `session-261224-104123-cne2`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 26 model calls.
- Files it changed: `src/store.ts`, `tests/store.test.ts`. Nothing else.
- Checked afterwards: read the diff line by line; `pnpm test` and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> In src/store.ts add an exported function toCsv(rows: readonly ScoreRow[]): string for the staff
> panel's score export. First line is the header:
> name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time. One line per row in the order
> given; day uses the existing dayOf(), time is local HH:MM:SS; median_ms is empty when medianMs is
> null. Quote a field with double quotes when it contains a comma, a double quote or a line break,
> doubling any double quote inside it. A name that starts with =, +, - or @ gets a leading apostrophe
> so a spreadsheet does not run it as a formula. Lines end with \r\n, including the last one. Add tests
> for all of this to tests/store.test.ts, keeping the existing tests. Follow .junie/AGENTS.md. Do not
> change any other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass. Do not commit.

## 2. Take-home card link (24 December 2026)

- Session: `session-261224-104326-1wfs`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 30 model calls.
- Files it created: `src/card-link.ts`, `tests/card-link.test.ts`. Nothing else.
- Checked afterwards: read the code line by line; `pnpm test` and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> Create src/card-link.ts and tests/card-link.test.ts. The game shows a QR code that opens a "take-home card" page on the player's phone; the card's contents travel in the address fragment, and these two pure functions write and read that fragment.
>
> export interface CardData { platform: Platform; deck: string; name: string; score: number; ids: string[] }
> (import type { Platform } from './engine/types.ts'; ids are one to three action ids from the deck, such as "ReformatCode", "$Undo" or "Refactorings.QuickListPopupAction".)
>
> export function encodeCard(data: CardData): string
> Returns the fragment without a leading '#', in this shape: v1.<platform>.<deck>.<score>.<name>.<id1>[.<id2>[.<id3>]]
> The dot is the separator. name and each id go through encodeURIComponent, and after that every '.' left inside them is written as %2E. Only the first three ids are written.
>
> export function decodeCard(fragment: string): CardData | null
> Accepts the fragment with or without a leading '#'. Returns null, and never throws, for anything that is not valid: a version other than v1; a platform other than mac or win; a deck that does not match /^[a-z0-9-]{1,20}$/; a score that is not a whole number from 0 to 9999999 written in plain digits; no ids or more than three; an id that after decoding does not match /^[A-Za-z0-9_.$-]{1,80}$/; broken percent-encoding. The name may be empty; after decoding it is cut to its first 12 characters.
>
> Tests must cover: a round trip for mac and for win; ids containing '.' and '$'; a name with a space, a dot and a non-ASCII letter; an empty name; one, two and three ids; a fourth id given to encodeCard being dropped; a leading '#'; and every invalid case listed above returning null.
>
> Follow .junie/AGENTS.md. Do not change any other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass. Do not commit.

## 3. Key sequences in the round engine (24 December 2026)

- Session: `session-261224-105255-6eut`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 61 model calls.
- Files it changed: `src/engine/types.ts`, `src/engine/input.ts`, `src/engine/round.ts`, `src/ui/labels.ts`, and
  the three test files named in the prompt. Nothing else.
- It reported one thing it could not finish: the type check failed in `src/card.ts`, a file the prompt told it not
  to touch. That error came from an unfinished edit of ours in that file, made while Junie was working; we fixed it.
- Checked afterwards: read the diff line by line; `pnpm test` and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> Add key sequences to the round engine, for a second deck whose prompts are 2 to 4 plain keys pressed one after another (for example Q, then E).
>
> 1. src/engine/types.ts: add
>    /** Plain keys pressed one after another, with no modifiers held. */
>    export interface Sequence { kind: 'seq'; codes: string[] }
>    and make Binding = Chord | DoubleTap | Sequence. codes are KeyboardEvent.code values such as 'KeyQ', 'Digit1', 'Space'.
>
> 2. src/engine/input.ts: sameBinding must compare two sequences (same codes in the same order). attemptMatches must return false for a sequence binding (a single press never completes a sequence). Add
>    export function sequenceStepMatches(attempt: Attempt, sequence: Sequence, step: number): boolean
>    which is true only when the attempt is a chord with no modifier held (meta, ctrl, alt, shift all false) and its code equals sequence.codes[step].
>
> 3. src/engine/round.ts, class Round. When the current entry's keys is a sequence, attempt() works like this (entry.also is ignored for such entries):
>    - The round keeps a step counter for the current prompt, starting at 0 and reset to 0 by every new prompt.
>    - A press that matches the current step and is not the last key: step goes up by one and the only new event is { type: 'step'; entry: DeckEntry; done: number; of: number } (done is the number of keys pressed so far, of is the sequence length). No points, no input lock, streak and lives unchanged.
>    - A press that matches the last key: a hit, exactly like a hit on a chord prompt today (record, streak, input lock, next prompt), with two differences: ms is still measured from the prompt appearing to this last press, but the time passed to speedPoints is Math.max(0, ms - 250 * (codes.length - 1)), so longer sequences are not punished for needing more presses; the record's ms stays the real time.
>    - Any other press: wrong, exactly like a wrong press today (life lost, streak reset, hint shown), and step goes back to 0.
>    - Add 'step' to the RoundEvent union, and add step: number to the object returned by the `current` getter (0 for entries that are not sequences).
>    Entries whose keys is a chord or a double tap must behave exactly as before.
>
> 4. src/ui/labels.ts: keycaps() returns one keycap per code for a sequence, in order, using the same key labels a chord's main key gets; bindingText() joins them with ' then '. Fix anything else that no longer type-checks, with the smallest change that keeps its behaviour.
>
> 5. Tests: add cases to tests/input.test.ts, tests/round.test.ts and tests/labels.test.ts covering every rule above, including: a 2-key and a 4-key sequence completed; the step event's done/of values; a wrong press in the middle costing a life, showing the hint and resetting the step so the whole sequence must be pressed again; a press with Shift held not matching; the 250 ms allowance per extra key in the points; the hint after hintAfterMs making a completed sequence 'hinted'; a skip after skipAfterMs with a half-pressed sequence; and that existing chord behaviour is unchanged. Keep every existing test.
>
> Follow .junie/AGENTS.md: the engine holds no timers and reads no clock. Do not touch src/decks/, vendor/, src/main.ts, src/staff.ts, src/board.ts or src/card.ts. Finish only when 'pnpm test' and 'pnpm typecheck' both pass. Do not commit.

## 4. The four tap options for a phone (24 December 2026)

- Session: `session-261224-112500-1wr5`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 37 model calls.
- Files it created: `src/choices.ts`, `tests/choices.test.ts`. Nothing else.
- Checked afterwards: read the code line by line; `pnpm test` and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> Create src/choices.ts and tests/choices.test.ts. On a phone there is no keyboard, so a prompt is answered by tapping one of four shortcuts. This pure function picks the four.
>
> import type { Binding, DeckEntry } from './engine/types.ts';
> export function pickChoices(entry: DeckEntry, entries: readonly DeckEntry[], random: () => number, count = 4): Binding[]
>
> Rules:
> - The result holds entry.keys once, plus up to count - 1 wrong answers ("distractors"), in an order shuffled with `random` (use shuffle from src/engine/rng.ts). The same `random` sequence must always give the same result; never call Math.random.
> - Distractors are the `keys` of other entries in `entries`. A distractor is never a sequence binding (kind 'seq'), never the same binding (sameBinding from src/engine/input.ts) as entry.keys or as any binding in entry.also, and never the same binding as another distractor already chosen.
> - Distractors should look like the right answer, so each candidate gets a score: when both the candidate and entry.keys are chords, 2 points for the same `code`, 1 point when all four modifier flags (meta, ctrl, alt, shift) are equal, and 1 point when the number of modifiers held is equal; when both are double taps, 2 points; otherwise 0. Shuffle the candidates with `random` first, then sort them by score, highest first, keeping the shuffled order among equal scores. Take the first (count - 1) * 2 of that list, shuffle those with `random`, and use the first count - 1 of them.
> - With too few candidates the result is simply shorter. If entry.keys is a sequence the result is [entry.keys].
> - The inputs are not changed.
>
> Tests must cover: the right answer is present exactly once; four results from a large deck; no two results are the same binding; a candidate equal to something in entry.also is never offered; sequence candidates are never offered; similar candidates are preferred (build a deck where three candidates share the code or modifiers and many do not, and check the three similar ones are chosen across several seeds); the same seed gives the same result and different seeds give different orders for at least one seed pair; a small deck gives a shorter result; a sequence entry gives [entry.keys]; `entries` containing the entry itself does not produce a duplicate; the input arrays are not mutated. Use createRng from src/engine/rng.ts for seeded randomness.
>
> Follow .junie/AGENTS.md. Do not change any other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if typecheck fails only in a file you did not touch, say so and stop). Do not commit.

## 5. What the mini editor shows for each action (24 December 2026)

- Session: `session-261224-113328-o3vb`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 25 model calls.
- Files it created: `src/editor-effects.ts`, `tests/editor-effects.test.ts`. Nothing else.
- Checked afterwards: read the code against each row of the prompt; `pnpm test` and `pnpm typecheck` pass. Committed unchanged.
- The drawing code that turns these frames into the editor on screen (`src/ui/editor.ts`) was not written by Junie.

Prompt:

> Create src/editor-effects.ts and tests/editor-effects.test.ts. Next to each prompt the game shows a tiny code editor, and after a correct answer the editor shows what that IDE action does. This module is the pure part: it returns what the editor should show. No DOM, no timers.
>
> export type LineMark = 'added' | 'changed' | 'removed' | 'selected' | 'current';
> export interface EditorLine { text: string; mark?: LineMark; breakpoint?: boolean; caret?: boolean }
> export interface EditorFrame {
>   lines: EditorLine[];
>   /** A floating list, such as a search box or a completion list. */
>   popup: { title: string; items: string[] } | null;
>   /** One line under the code, such as "Running". */
>   status: string | null;
>   /** The project tree is showing. */
>   sidebar: boolean;
> }
> export const BASE_LINES: readonly string[]   // the six lines below, exactly
> export function baseFrame(): EditorFrame
> export function effectFrame(effect: string, label: string): EditorFrame
>
> The base code, lines numbered from 0 (two-space indent, single quotes):
> 0  function greet(player) {
> 1    const name = player.name
> 2    const msg = 'gg ' + name
> 3    console.log(msg)
> 4    player.cheer()
> 5  }
>
> baseFrame(): the six lines with no marks, caret: true on line 3 only, popup null, status null, sidebar false.
>
> effectFrame(effect, label) starts from baseFrame() and changes only what the row says. `label` is the action's display name and is used only as a popup title.
> - 'duplicate': a copy of line 3 is inserted after it; the copy (index 4) has mark 'added' and the caret; line 3 loses the caret. Seven lines.
> - 'delete-line': line 3 gets mark 'removed'.
> - 'comment': line 3's text becomes "  // console.log(msg)" with mark 'changed'.
> - 'reformat': lines 1 to 4 get mark 'changed'.
> - 'rename': every "msg" becomes "message" (lines 2 and 3); those two lines get mark 'changed'.
> - 'move-up': lines 3 and 4 swap; "  player.cheer()" (now index 3) has mark 'changed' and the caret.
> - 'move-down': lines 3 and 4 swap; "  console.log(msg)" (now index 4) has mark 'changed' and the caret.
> - 'undo': line 3 gets mark 'changed'; status 'Undone'.
> - 'select-more': lines 1 to 4 get mark 'selected'.
> - 'select-less': line 3 gets mark 'selected'.
> - 'multi-caret': lines 2 and 3 get mark 'selected' and caret true.
> - 'complete': popup { title: label, items: ['log', 'warn', 'error'] }.
> - 'jump': the caret moves to line 2, which gets mark 'current'.
> - 'extract': a new line "  const greeting = 'gg '" with mark 'added' is inserted before line 2; the old line 2 (now index 3) becomes "  const msg = greeting + name" with mark 'changed'. Seven lines; the caret stays on the console.log line.
> - 'breakpoint': line 3 gets breakpoint true.
> - 'run': status 'Running greet()'.
> - 'debug': line 3 gets breakpoint true and mark 'current'; status 'Paused at line 4'.
> - 'step': the caret moves to line 4, which gets mark 'current'; status 'Paused at line 5'.
> - 'popup': popup { title: label, items: ['greet', 'player', 'name'] }.
> - 'bulb': popup { title: label, items: ['msg: string'] }.
> - 'terminal': status 'Terminal: $'.
> - 'project': sidebar true.
> - anything else: the same as baseFrame().
>
> Every call returns new objects: changing a returned frame must not change BASE_LINES or a later result.
>
> Tests: one test per row above checking the exact lines (text, mark, breakpoint, caret), popup, status and sidebar; baseFrame(); an unknown effect; that results are independent copies; that exactly one line has the caret in every effect except 'multi-caret' (two); and that every effect name used in src/decks/ide.generated.ts (read the `effect` values from IDE_DECK.mac and IDE_DECK.win) gives a frame that differs from baseFrame().
>
> Follow .junie/AGENTS.md. Do not change any other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if typecheck fails only in a file you did not touch, say so and stop). Do not commit.

## 6. Tests for the platform module (24 December 2026)

- Session: `session-261224-114434-vtzn`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 28 model calls.
- File it created: `tests/platform.test.ts` (18 tests). Nothing else; it was told to change no production code and to report a bug instead of fixing one. It reported none.
- Checked afterwards: read every test; `pnpm test` (168 tests) and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> src/platform.ts has no tests. Create tests/platform.test.ts that covers its three exported functions. Do not change src/platform.ts or any other file: if a test shows a real bug, leave the failing expectation out, and describe the bug in your final message instead of fixing it.
>
> Read src/platform.ts and src/engine/types.ts first. Cover:
>
> detectPlatform(userAgent, platformHint)
> - real-looking user agent strings for macOS Chrome, an iPhone, an iPad, Windows Chrome, Linux Firefox and Android Chrome: the first three give 'mac', the others 'win';
> - the hint alone decides when the user agent says nothing ('MacIntel' gives 'mac', 'Win32' gives 'win');
> - an empty user agent and no hint gives 'win'.
>
> playable(entries, reach, keyboard)
> Build small DeckEntry fixtures by hand with a helper (a chord on KeyL; a chord on F6; a chord on Delete; a double tap of Shift; a sequence; an entry whose reach is 'app'; an entry whose main key is KeyD but whose `also` list holds a Delete chord; a double-tap entry whose `also` list holds a Home chord).
> - with reach 'tab' the 'app' entry is left out; with reach 'app' it is kept;
> - functionKeys false leaves out the F6 entry and nothing else; true keeps it;
> - navigationKeys false leaves out the Delete entry; true keeps it;
> - an alternative binding on Delete does NOT remove an entry whose main key is an ordinary chord;
> - an entry whose main binding is not a chord is removed when one of its alternatives needs a navigation key and navigationKeys is false (this is what the code does today: assert it, and say in a comment that it mirrors current behaviour);
> - order is kept and the input array is not changed;
> - with the real deck (IDE_DECK from src/decks/ide.generated.ts, both 'mac' and 'win'): everything allowed gives the whole list; reach 'tab' gives fewer entries than reach 'app'; no entry returned for functionKeys false has a main chord on F1 to F12.
>
> keyboardLock(nav)
> - an object with no `keyboard` gives null; `keyboard` without `lock` gives null; `lock` that is not a function gives null;
> - with a `lock` function it returns a function, and calling that calls `lock` exactly once, on the keyboard object (check `this`), with no arguments, and returns its promise.
> Pass fake objects as the argument; do not touch the real `navigator`.
>
> Follow .junie/AGENTS.md. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if typecheck fails only in a file you did not touch, say so and stop). Do not commit.

## 7. A title for the round (24 December 2026)

- Session: `session-261224-120310-1vxb`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 34 model calls. Started from the command line; the session is listed in WebStorm under Agent Sessions (JetBrains Air).
- Files it created: `src/rank.ts`, `tests/rank.test.ts`. Nothing else.
- Checked afterwards: before committing, the uncommitted changes were gone through file by file in WebStorm, in JetBrains Air's Code Review opened from the Agent Sessions panel. WebStorm put a warning mark on the import of `decks/index.ts` in both new files and nothing else; the whole project writes that import the same way, so it stays. The code was also read against the prompt; `pnpm test` (178 tests) and `pnpm typecheck` pass. Committed unchanged.
- The result screen's use of it (`src/main.ts`, `src/ui/styles.css`) was not written by Junie.

Prompt:

> Create src/rank.ts and tests/rank.test.ts. The result screen will show the player a title for the round, based only on how many prompts they answered from memory (without the hint), so the title is about what their hands know and not about speed. No DOM, no timers, no randomness.
>
> import type { DeckId } from './decks/index.ts';
>
> export interface Rank {
>   /** 0 is the lowest of five levels, 4 the highest. */
>   level: 0 | 1 | 2 | 3 | 4;
>   title: string;
>   /** How many more answers from memory reach the next level in a round of this length; null at the top level. */
>   toNext: number | null;
>   /** The next level's title; null at the top level. */
>   nextTitle: string | null;
> }
> export const RANK_TITLES: Record<DeckId, readonly [string, string, string, string, string]>
> export function rankFor(deck: DeckId, fromMemory: number, seconds: number): Rank
>
> Titles, lowest to highest, exactly:
> - 'ide':   'Mouse Regular', 'Hint Reader', 'Shortcut Learner', 'Keyboard Regular', 'Keymap Native'
> - 'arena': 'Fresh Spawn', 'Key Finder', 'Combo Learner', 'Combo Regular', 'Kit Master'
>
> Levels are set for a 60-second round and scale with the round length. The number of answers from memory needed for levels 1 to 4 in a 60-second round is 1, 5, 10 and 16. For another length, each threshold is Math.max(1, Math.ceil(threshold * seconds / 60)), and after that each threshold must be at least one more than the one below it (so in a very short round the four thresholds are still four different numbers, for example 1, 2, 3, 4 for a 5-second round). A player is at the highest level whose threshold they have reached; below the first threshold they are at level 0.
>
> Inputs that make no sense are cleaned, not thrown on: fromMemory is floored and anything below 0 or not a finite number counts as 0; seconds that is not a finite number or is below 1 counts as 60.
>
> toNext is the next level's threshold minus the cleaned fromMemory (always at least 1); at level 4 toNext and nextTitle are null.
>
> Examples for 60 seconds: 0 -> level 0, toNext 1; 1 -> level 1, toNext 4; 4 -> level 1, toNext 1; 5 -> level 2; 9 -> level 2, toNext 1; 10 -> level 3; 15 -> level 3, toNext 1; 16 and 40 -> level 4, toNext null.
> Examples for 30 seconds: thresholds 1, 3, 5, 8. For 90 seconds: 2, 8, 15, 24. For 15 seconds: 1, 2, 3, 4.
>
> Tests: every example above for both decks (titles included, and nextTitle); the 30, 90, 15 and 5 second thresholds checked at each boundary (one below and exactly on); cleaned inputs (NaN, -3, 2.9, Infinity for fromMemory; NaN, 0, -5 for seconds); that level never goes down as fromMemory goes up from 0 to 40 for round lengths 5, 15, 30, 45, 60, 90 and 120; that the five titles of a deck are all different; that RANK_TITLES has an entry for every key of DECKS in src/decks/index.ts.
>
> Follow .junie/AGENTS.md. Do not change any other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if typecheck fails only in a file you did not touch, say so and stop). Do not commit.

## 8. A "once" mode in the round engine, for the drill (24 December 2026)

- Session: `session-261224-121401-edn0`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 36 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it changed: `src/engine/round.ts` (+18, -8), `tests/round.test.ts` (+154). Nothing else.
- Checked afterwards: before committing, every difference in `round.ts` was stepped through in WebStorm in JetBrains Air's Code Review, and the new tests were opened there; WebStorm marked nothing. The diff was also read against the prompt; `pnpm test` (189 tests) and `pnpm typecheck` pass. Committed unchanged.

Prompt:

> Add a "once" mode to the round engine in src/engine/round.ts, with tests in tests/round.test.ts. The game will use it for a short drill after a round: the player's three slowest prompts are asked again, each one once, and the drill ends when the last has been answered.
>
> Read src/engine/round.ts and tests/round.test.ts first.
>
> Change:
> 1. RoundConfig gets `once: boolean` with the doc comment "Ask each entry once, in the order given, and end the round when the last one is answered or skipped." DEFAULT_ROUND has once: false.
> 2. The reason a round ends can now also be 'done': add it to the 'over' event's reason and to RoundSummary.reason (both become 'time' | 'lives' | 'done').
> 3. When config.once is true:
>    - prompts come in exactly the order of the entries passed to the constructor: no shuffling, no ordering by tier, no reshuffle, and the same entry is never asked twice, even if the entries array holds the same id twice in a row (ask every array element once, in order);
>    - when the last entry is hit (with or without the hint) the events are the 'hit' event followed by { type: 'over', reason: 'done' }, with no 'prompt' event after it;
>    - when the last entry is skipped by the timer the events are the 'skip' event followed by { type: 'over', reason: 'done' };
>    - time running out still ends the round with reason 'time', and losing the last life still ends it with reason 'lives', exactly as today;
>    - after it is over, state is 'over', current is null, and tick() and attempt() return [].
>    Hints, wrong presses, sequences ('step' events), scoring, the lock after a hit and the summary work exactly as in an ordinary round.
> 4. When config.once is false nothing changes. Every existing test must still pass without being edited.
>
> Tests to add (keep the existing ones as they are): the order of prompts in once mode for entries of mixed tiers given in an order that tier sorting would change; hit, hit, hit on three entries ends with 'done' and summary().reason === 'done' with three records; the last entry answered after its hint still ends with 'done' and its record's outcome is 'hinted'; the last entry skipped by the timer ends with 'done' and the record's outcome is 'skipped'; a skipped first entry is not asked again; time running out in once mode gives 'time'; lives running out in once mode gives 'lives'; a sequence entry in once mode gives 'step' events and then 'hit' and 'done'; nothing more happens after 'done'; one entry only (the shortest drill); and an ordinary round (once false) given three entries still goes on past three prompts.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/round.ts and tests/round.test.ts. If 'pnpm typecheck' fails in another file because of the wider reason type, do not edit that file: say which line fails and stop. Finish only when 'pnpm test' passes and 'pnpm typecheck' either passes or fails only as just described. Do not commit.

## 9. Saving a drill's result with the score (24 December 2026)

- Session: `session-261224-121604-woc0`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 29 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it changed: `src/store.ts` (+32, -1), `tests/store.test.ts` (+73, -11). Nothing else.
- Checked afterwards: before committing, both files were gone through in WebStorm in JetBrains Air's Code Review (every difference in `store.ts`); WebStorm marked nothing. The diff was also read against the prompt. "All Tests" run from WebStorm: 196 passed, with the drill screens that use this function already in place; `pnpm typecheck` passes. Committed unchanged.

Prompt:

> The game is getting a short drill after each round: the player's slowest prompts (up to three) are asked again once each. Record its result with the player's score. Change src/store.ts and tests/store.test.ts only.
>
> Read src/store.ts and tests/store.test.ts first.
>
> 1. ScoreRow gets two optional fields, after `at`:
>    /** The drill after the round: how many of the player's slowest prompts were asked again. Absent if no drill was played. */
>    drillAsked?: number;
>    /** How many of those the player answered from memory (before the hint) in the drill. */
>    drillFromMemory?: number;
>
> 2. New function:
>    /** Writes a drill's result onto a saved score. Returns the stored rows. */
>    export function setDrill(id: string, asked: number, fromMemory: number, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ScoreRow[]
>    - loads the rows with loadScores(storage), and on the row whose id matches sets drillAsked and drillFromMemory, leaving every other field and every other row as it was, and keeping the order;
>    - the numbers are cleaned first: each is floored; anything that is not a finite number, or is below 0, counts as 0; fromMemory can never be more than asked (it is lowered to asked);
>    - writes the rows back under the same storage key that saveScore uses and returns them;
>    - if no row has that id, nothing is written (setItem is not called) and the rows are returned as loaded;
>    - if setItem throws (storage full or blocked), the error is swallowed and the updated rows are still returned, the same way saveScore behaves;
>    - a second call for the same id replaces the first result.
>
> 3. toCsv gets two more columns at the END of each line, after `time`: `drill_asked` and `drill_from_memory`. The header becomes
>    name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_from_memory
>    A row without a drill has both fields empty (the line ends with two commas after the time). A row with drillAsked 3 and drillFromMemory 0 ends with ",3,0". If only one of the two fields is present on a row, treat the missing one as empty. Everything else about toCsv stays as it is.
>
> Tests: update the existing toCsv expectations for the new header and the two new columns, and add tests for every bullet above (use a small in-memory storage object with getItem and setItem, as the existing tests do, plus one whose setItem throws and one that counts setItem calls). Also check that dayBoard and ranked give the same result for rows with and without the drill fields.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/store.ts and tests/store.test.ts. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if typecheck fails only in a file you did not touch, say so and stop). Do not commit.

## 10. The round's count for a drill, and a day's drill summary (24 December 2026)

- Session: `session-261224-122341-ds9s`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 38 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it changed: `src/store.ts` (+9, -6), `tests/store.test.ts` (+23, -23), `src/main.ts` (the one call it was asked to change), new `src/drill-stats.ts` (41 lines) and `tests/drill-stats.test.ts` (81 lines). Nothing else.
- Checked afterwards: before committing, all five files were gone through in WebStorm in JetBrains Air's Code Review; WebStorm marked nothing. The diff was also read against the prompt. "All Tests" run from WebStorm: 205 passed; `pnpm typecheck` passes. One scripted round and drill in Chromium saved `drillAsked`, `drillBefore` and `drillFromMemory` on the score, and the staff page showed the sentence built from them. Committed unchanged.

Prompt:

> After a round the game offers a short drill: the player's slowest prompts (up to three) are asked again once each. src/store.ts already saves how many were asked (drillAsked) and how many were answered from memory in the drill (drillFromMemory). Two things are missing: how many of those same prompts the player had answered from memory in the round itself, and a summary of a day's drills for the staff page.
>
> Read src/store.ts, tests/store.test.ts and the function showDrillDone in src/main.ts first.
>
> Part 1, in src/store.ts and tests/store.test.ts:
> 1. ScoreRow gets one more optional field, between drillAsked and drillFromMemory:
>    /** Of the prompts asked again in the drill, how many the player had answered from memory in the round itself. */
>    drillBefore?: number;
> 2. setDrill changes its signature to
>    setDrill(id: string, drill: { asked: number; before: number; fromMemory: number }, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ScoreRow[]
>    It writes drillAsked, drillBefore and drillFromMemory onto the matching row. `before` is cleaned exactly like `fromMemory`: floored, anything not finite or below 0 counts as 0, and never more than asked. Everything else about setDrill stays as it is.
> 3. toCsv gets the column `drill_before` between `drill_asked` and `drill_from_memory`, empty when the field is absent. The header becomes
>    name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory
> 4. In src/main.ts change ONLY the one call of setDrill inside showDrillDone, to
>    setDrill(played.rowId, { asked, before: played.before, fromMemory }, scoreStorage);
>    Change nothing else in src/main.ts.
>
> Part 2, a new file src/drill-stats.ts with tests in tests/drill-stats.test.ts:
>
>    import type { ScoreRow } from './store.ts';
>
>    export interface DrillStats {
>      /** Rounds in the rows given. */
>      rounds: number;
>      /** Rounds that were followed by a drill. */
>      drills: number;
>      /** Prompts asked again, over all drills. */
>      asked: number;
>      /** Of those, how many had been answered from memory in the round. */
>      before: number;
>      /** Of those, how many were answered from memory in the drill. */
>      after: number;
>    }
>
>    export function drillStats(rows: readonly ScoreRow[]): DrillStats
>    export function drillLine(stats: DrillStats): string
>
>    drillStats: a row counts as a drill only if its drillAsked is a finite number of 1 or more (floored). For such a row, asked adds floor(drillAsked); before adds the row's drillBefore and after adds its drillFromMemory, each floored, each counted as 0 when missing, not finite or below 0, and each capped at that row's asked. Rows without a drill only add to rounds. It is a pure function: it does not read storage and does not change the rows.
>
>    drillLine gives the sentence the staff page shows. Exact texts:
>    - stats.drills is 0: "No drill played yet."
>    - otherwise: "{drills} of {rounds} rounds went on to the drill. Of the {asked} prompts asked again, {before} had been answered from memory in the round and {after} were in the drill."
>      with "round" instead of "rounds" when rounds is 1, "prompt" instead of "prompts" when asked is 1, and "had been answered" / "were" replaced by "had been answered" / "was" when after is 1 (so: "... 0 had been answered from memory in the round and 1 was in the drill.").
>    Example: drillLine({ rounds: 12, drills: 5, asked: 14, before: 3, after: 9 }) is
>    "5 of 12 rounds went on to the drill. Of the 14 prompts asked again, 3 had been answered from memory in the round and 9 were in the drill."
>
> Tests: update the existing setDrill and toCsv tests for the new signature, field and column, and add tests for each rule above, including: no rows; rows with no drill; a mix; a row whose drillFromMemory or drillBefore is larger than its drillAsked; missing drillBefore on a drilled row; drillAsked of 0, NaN and 2.9; the example sentence word for word; each singular form; and that drillStats does not change the array it is given.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/store.ts, tests/store.test.ts, src/drill-stats.ts, tests/drill-stats.test.ts, and the one line in src/main.ts named above. Finish only when 'pnpm test' and 'pnpm typecheck' both pass. Do not commit.

## 11. Counting how each prompt went, per day and deck (24 December 2026)

- Session: `session-261224-123423-1okk`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 36 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it created: `src/tally.ts` (157 lines) and `tests/tally.test.ts` (222 lines). Nothing else.
- Checked afterwards: before committing, both files were opened in WebStorm in JetBrains Air's Code Review (WebStorm marked nothing in `tally.ts`); a new file cannot be scrolled there with the clicks available, so the whole of `tally.ts` was also read from disk against the prompt. "All Tests" run from WebStorm: 218 passed, with the screens that use the module in place; `pnpm typecheck` passes. One scripted round in Chromium wrote its three prompts into the stored counts. Committed unchanged.

Prompt:

> The game should keep a count, per day and per deck, of how each prompt went for the people who played: how often it was asked, answered from memory, answered only after the hint, or skipped. Staff and the second screen will use it to show which shortcuts the day's players did not know. Write the module for it: a new file src/tally.ts with tests in tests/tally.test.ts. Do not wire it into any screen; that is done separately.
>
> Read src/store.ts first and follow its style (storage passed in as an argument with localStorage as the default, broken stored data never throws, a write that fails is swallowed).
>
>    export interface PromptTally {
>      /** Times the prompt was shown and then answered or skipped. */
>      asked: number;
>      /** Answered before the hint. */
>      fromMemory: number;
>      /** Answered after the hint was showing. */
>      hinted: number;
>      /** Not answered before the game moved on. */
>      skipped: number;
>    }
>
>    /** Entry id -> its counts. */
>    export type DeckTally = Record<string, PromptTally>;
>
>    /** Day (as dayOf in src/store.ts gives it, "2026-12-24") -> deck id -> counts. */
>    export type Tallies = Record<string, Record<string, DeckTally>>;
>
>    export interface TallyRecord {
>      id: string;
>      outcome: 'hit' | 'hinted' | 'skipped';
>    }
>
>    export interface HardRow extends PromptTally {
>      id: string;
>    }
>
> Functions:
>
> 1. addRound(tallies: Tallies, day: string, deck: string, records: readonly TallyRecord[]): Tallies
>    Pure. Returns a new Tallies with the records counted in; the object given, and everything inside it, is left unchanged (other days and decks may be shared by reference, but nothing is mutated). Each record adds 1 to asked and 1 to fromMemory ('hit'), hinted ('hinted') or skipped ('skipped') of its id. The same id may appear several times in one round. An empty records list returns tallies with the same content (it must not add an empty day or deck).
>
> 2. loadTallies(storage: Pick<Storage, 'getItem'> = localStorage): Tallies
>    Reads the key 'keybind-rush.tally.v1'. Anything that is not the expected shape is dropped piece by piece: a non-object at any level is skipped, and a count that is not a finite number of 0 or more counts as 0 (counts are floored). A prompt whose asked is 0 after cleaning is dropped, and a deck or day left with nothing is dropped. Broken JSON or a missing key gives {}.
>
> 3. saveTallies(tallies: Tallies, storage: Pick<Storage, 'setItem'> = localStorage): Tallies
>    Writes under the same key, swallows a failing setItem, returns tallies.
>
> 4. dropDay(tallies: Tallies, day: string): Tallies
>    Pure. The same tallies without that day; unchanged content if the day is not there.
>
> 5. hardest(deck: DeckTally | undefined, minAsked = 3, limit = 5): HardRow[]
>    The prompts the players knew least. Only prompts with asked >= minAsked. Ordered by the share fromMemory / asked, lowest first; ties by asked, highest first; then by id in plain string order. At most limit rows. undefined or an empty deck gives [].
>
> 6. tallyCsv(tallies: Tallies, nameOf: (deck: string, id: string) => string): string
>    Header: day,deck,id,name,asked,from_memory,hinted,skipped
>    One line per prompt, ordered by day, then deck, then id (plain string order). Lines end with \r\n, the header included, as toCsv in src/store.ts does. A field containing a comma, a double quote, a carriage return or a line feed is wrapped in double quotes with inner quotes doubled, and a name starting with =, +, - or @ gets a leading apostrophe, both exactly as toCsv does it. With no data the result is the header line alone.
>
> Tests in tests/tally.test.ts for every rule above, including: addRound does not change its input (freeze the input with Object.freeze at every level and check nothing throws and the input still equals a copy taken before); two rounds on the same day and deck add up; a second deck and a second day stay separate; every kind of broken stored data in loadTallies (not JSON, an array, null, a number where an object should be, negative, NaN and fractional counts, asked 0); save then load gives the same tallies; setItem that throws; dropDay; hardest with ties at each level, with minAsked and limit, and with a prompt that was never answered from memory; tallyCsv ordering, escaping and the empty case.
>
> Follow .junie/AGENTS.md. Create only src/tally.ts and tests/tally.test.ts and change no other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass. Do not commit.

## 12. Late and mistaken presses no longer cost extra lives (24 December 2026)

- Why: found by playing. In a round on the live Arena deck a combo timed out, the two keys for it arrived just after, landed on the next combo and took two of three lives.
- Session: `session-261224-131337-6lor`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 71 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it changed: `src/engine/round.ts` (+8), `tests/round.test.ts` (+126, -6; six existing tests got `wrongLockMs: 0` or `skipGraceMs: 0` in their config, none was removed). Nothing else.
- Checked afterwards: before committing, every difference in `round.ts` was stepped through in WebStorm in JetBrains Air's Code Review, and the test file was opened there; WebStorm marked nothing. The diff was also read against the prompt. "All Tests" run from WebStorm: 229 passed; `pnpm typecheck` passes. Committed unchanged.

Prompt:

> Two things in the round engine punish a player for something that is not a mistake. Fix both in src/engine/round.ts, with tests in tests/round.test.ts.
>
> What happens today (seen in a real round on the Arena deck): a two-key combo was on screen for 8 seconds and was skipped by the timer; the player's two key presses for it arrived a moment later, landed on the NEXT combo, and each counted as a wrong press, so one late answer cost two of three lives. And in any combo, a player who has the wrong combo in their fingers loses one life per key of it.
>
> Read src/engine/round.ts and tests/round.test.ts first.
>
> Change:
> 1. RoundConfig gets two fields, after lockMs:
>    /** After a prompt is skipped, input is ignored for this long: a press aimed at the old prompt must not cost a life. */
>    skipGraceMs: number;
>    /** After a wrong press, input is ignored for this long, so the rest of a mistaken combo does not cost more lives. */
>    wrongLockMs: number;
>    DEFAULT_ROUND: skipGraceMs: 700, wrongLockMs: 350.
> 2. When tick() skips a prompt at time `now`, input is ignored until now + skipGraceMs. It uses the same mechanism as the lock after a hit (the existing lockedUntil): an attempt made while locked changes nothing and returns only what tick() produced for that time.
> 3. When attempt() counts a wrong press at time `now` and the round goes on (the last life was not lost), input is ignored until now + wrongLockMs. The 'wrong' event and the 'hint' event that may follow it are emitted exactly as today.
> 4. An attempt exactly at the moment the lock ends (now === lockedUntil) is accepted, as it is today for the lock after a hit.
> 5. The timer keeps running while input is ignored: the hint still appears, a prompt can still be skipped, the round can still end on time.
> 6. With skipGraceMs: 0 and wrongLockMs: 0 the round behaves exactly as it did before this change.
> 7. Everything else stays as it is, including once mode, scoring, 'step' events and the summary.
>
> Existing tests: some press a wrong key several times in a row at close timestamps and will now see the later presses ignored. Keep what each of those tests checks, and make it pass either by passing wrongLockMs: 0 (and skipGraceMs: 0 where needed) in that test's config or by moving its timestamps; do not delete a test or loosen an expectation.
>
> Tests to add: a press 100 ms after a skip is ignored (no 'wrong' event, lives unchanged, same prompt still current) and the same press after skipGraceMs counts; the Arena case above as one test (a two-key sequence entry is skipped, both late keys arrive within the grace time, no life is lost); a second wrong press inside wrongLockMs is ignored and one after it counts; three quick wrong keys on a sequence entry cost one life, not three; a correct press inside wrongLockMs is ignored too and the same press after it is a hit with outcome 'hinted'; the boundary in rule 4 for both new locks; rule 5 (hint and skip happen while locked); rule 6 for both; losing the last life still ends the round with reason 'lives'; once mode: a late press after the skip of a middle entry does not count against the next entry.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/round.ts and tests/round.test.ts. If 'pnpm test' fails in another test file because of the new locks, do not edit that file: say which test fails and stop. Finish only when 'pnpm typecheck' passes and 'pnpm test' passes or fails only as just described. Do not commit.

## 13. The link from the take-home card to a practice of its three prompts (24 December 2026)

- Session: `session-261224-131722-bxy3`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 37 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it created: `src/practice.ts` (66 lines) and `tests/practice.test.ts` (105 lines). Nothing else.
- Checked afterwards: before committing, both files were opened in WebStorm in JetBrains Air's Code Review. WebStorm marked nothing in `practice.ts`; it shows one warning mark on the test file, whose text cannot be read with the clicks available. `practice.ts` was also read whole from disk against the prompt. "All Tests" run from WebStorm: 245 passed; `pnpm typecheck` passes. Committed unchanged.

Prompt:

> The take-home card (card.html, opened on the player's phone from a QR code) lists the player's three slowest prompts. It is getting a link, "Practise these three", that opens the game and asks exactly those prompts. Write the small module that builds that link and reads it back: a new file src/practice.ts with tests in tests/practice.test.ts. Do not change the card page or the game; they are wired separately.
>
> Read src/card-link.ts (the same ids travel in the card's own address, and its rules for an id are the ones to keep) and src/engine/types.ts first.
>
>    import type { DeckEntry, Platform } from './engine/types.ts';
>
> 1. export function practiceQuery(deck: string, platform: Platform, ids: readonly string[]): string
>    The query string for the game's address, starting with '?':
>      ?deck=<deck>&keymap=<platform>&practice=<id>.<id>.<id>
>    - at most the first three ids are used; an id that appears twice is used once (first place kept);
>    - an id that does not match /^[A-Za-z0-9_.$-]{1,80}$/ is left out;
>    - each id is written with encodeURIComponent and then every '.' inside it replaced by '%2E', exactly as encodePart in src/card-link.ts does, so the dots between ids stay unambiguous;
>    - deck is written with encodeURIComponent;
>    - if no id is left, the result is '' (the card then shows no link).
>    Example: practiceQuery('ide', 'mac', ['GotoDeclaration', '$Undo', 'EditorDuplicate']) is
>    '?deck=ide&keymap=mac&practice=GotoDeclaration.%24Undo.EditorDuplicate'
>
> 2. export function practiceEntries(value: string | null, entries: readonly DeckEntry[]): DeckEntry[]
>    Reads the value of the `practice` parameter as URLSearchParams.get('practice') returns it (URLSearchParams has already decoded percent signs once, so '%2E' inside an id arrives as '.'; that makes a dot inside an id look like a separator, so this function must also try to join neighbouring parts: see the rule below) and returns the matching entries of the deck, in the order of the link.
>    - null, '' or a value longer than 300 characters gives [];
>    - split the value on '.'; walk the parts from the left; at each position take the LONGEST run of consecutive parts that, joined with '.', is the id of an entry in `entries`, and continue after it; a part that starts no known id is skipped;
>    - an entry is returned once even if the link names it twice; at most three entries are returned;
>    - it never throws.
>    Examples, with entries whose ids are 'A', 'B', 'C', 'D' and 'X.Y':
>      'A.B.C' -> A, B, C;  'A.X.Y.B' -> A, X.Y, B;  'A.nope.B' -> A, B;  'A.A.B' -> A, B;  'A.B.C.D' -> A, B, C;  'X.A' -> A (X alone is no id).
>
> Tests in tests/practice.test.ts for every rule and example above. Build the test entries with a small helper (a DeckEntry needs id, name, blurb, group, tier, effect, keys, also, reach; see src/engine/types.ts and how other tests in tests/ make one). Also test the round trip with the real IDE deck: for the first three entries of DECKS.ide.entries.mac (from src/decks/index.ts), new URLSearchParams(practiceQuery('ide', 'mac', ids)).get('practice') given to practiceEntries returns those three entries in order, and the same for a list that contains the id '$Undo' if the deck has it.
>
> Follow .junie/AGENTS.md. Create only src/practice.ts and tests/practice.test.ts and change no other file. Finish only when 'pnpm test' and 'pnpm typecheck' both pass (if either fails only because of a file you did not touch, say which and stop). Do not commit.

## 14. The deck builder reads the measured Windows tables (24 December 2026)

- Why: Windows was measured the same day (67 of 71 shortcuts reached a plain tab in Chrome and in Edge), and the builder still treated every Windows shortcut as arriving.
- Session: `session-261224-140513-1nkk`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 61 model calls. Started from the command line; listed in WebStorm under Agent Sessions.
- Files it changed: `tools/build-deck.ts` (+47, -4) and the new `tests/build-deck.test.ts` (189 lines). Nothing else.
- Checked afterwards: before committing, the test file was opened and differences in `build-deck.ts` were stepped through in WebStorm in JetBrains Air's Code Review (four of its six were on screen; the whole diff was also read in the terminal against the prompt); WebStorm marked nothing. "All Tests" run from WebStorm on Junie's files alone: 260 passed. Committed unchanged.
- Changed afterwards by Claude Code, in the next commit: rule 4b of the prompt was wrong. It let a measured "delivered" override the browser's reserved list, and the measurement had Ctrl+Shift+T (reopen closed tab) as delivered only because the newly opened test browser had no closed tab. A reserved shortcut now stays out of an ordinary tab whatever was measured; one expectation in Junie's test changed with it.

Prompt:

> The deck builder treats every Windows shortcut that is not on the browser's reserved list as reaching the page, without any measurement. Windows is now measured (one table per browser, same shape as the macOS table). Teach tools/build-deck.ts to use those tables, with tests in a new file tests/build-deck.test.ts.
>
> Read tools/build-deck.ts, tools/keymap.ts, tools/gen-deck.ts and data/delivery/macos-chromium.json first.
>
> A Windows table looks like this (other fields may be present and are ignored):
>   { "platform": "win", "browser": "Google Chrome, plain tab, not fullscreen", "results": { "ctrl shift A": "delivered", "ctrl shift N": "taken" } }
> "delivered": the page received the keydown. "taken": the browser or Windows acted on it and the page did not get it.
>
> Change in tools/build-deck.ts:
> 1. DeliveryTable: `results` values may also be 'taken'; add an optional field `browser?: string`.
> 2. buildIdeDeck's input gets an optional field `winDelivery?: DeliveryTable[]` (after macDelivery). Keys of each table's `results` are normalised with normaliseKeystroke, as is done for macDelivery.
> 3. If winDelivery is missing or an empty array, the built deck is exactly what it is today (rule 6 below does not apply). tests/deck.test.ts must keep passing without any change to it or to the generated deck.
> 4. If winDelivery has at least one table, a Windows keystroke is judged in this order:
>    a. systemBlock says it is unusable: unchanged, that reason.
>    b. Every table that lists the keystroke says 'delivered', and at least one table lists it: reach 'tab'. This holds even if the keystroke is in BROWSER_RESERVED.win: the measurement wins.
>    c. At least one table says 'taken' for it, and it is in BROWSER_RESERVED.win: reach 'app', as today.
>    d. At least one table says 'taken' for it, and it is not in BROWSER_RESERVED.win: not usable, with the reason
>       `measured: ${names} on Windows acted on it and the page got nothing`
>       where names is the first word-group of the `browser` field of each table that says 'taken', in the order of the tables, joined with ' and '. The first word-group is the text before the first comma, trimmed ("Google Chrome, plain tab, not fullscreen" gives "Google Chrome"); a table with no `browser` field is called "the browser".
>    e. No table lists it, and it is in BROWSER_RESERVED.win: reach 'app', as today.
>    f. No table lists it otherwise: not usable, with the reason 'not measured yet on Windows'.
> 5. The macOS side does not change at all: winDelivery tables never affect a macOS keystroke, and macDelivery never affects a Windows one.
> 6. Everything else in buildIdeDeck stays as it is: the answer shown is the keymap's first shortcut and must be usable itself, alternatives count only if reachable wherever the main binding is, double taps always reach a tab, the excluded list and its reason format.
>
> Keep judge() small: put the Windows decision in its own function.
>
> Tests (tests/build-deck.test.ts) build tiny keymaps in the test itself with parseKeymap from short XML strings (look at tests/keymap.test.ts for how keymap XML is written there) and call buildIdeDeck directly with a small curated list and a names map. Cover: rule 3 for both a missing and an empty winDelivery (same entries as today for a plain shortcut and for one in BROWSER_RESERVED.win); each of 4a to 4f; 4b with two tables that both say delivered; 4d with one table and with two tables (both names in the reason, in table order), and with a table that has no browser field; a keystroke delivered in one table and taken in the other is not 'tab'; keys written as "control shift a" in a table are matched; rule 5 in both directions; an action whose first Windows shortcut is taken but whose second is delivered is excluded for Windows (the first must be usable) and still present for macOS; an alternative shortcut that is taken is dropped from `also` while the entry stays.
>
> Follow .junie/AGENTS.md. Do not change any file other than tools/build-deck.ts and the new tests/build-deck.test.ts. Do not run `pnpm deck` and do not edit src/decks/ide.generated.ts or tools/gen-deck.ts. Finish only when 'pnpm typecheck' and 'pnpm test' pass. Do not commit.

## 15. A first prompt that is shown with its answer (24 December 2026)

- Why: two outside reads of the README the same day said shortcuts with several keys sit awkwardly against the brief's "simple controls anyone can understand instantly". The answer used to light up only after two seconds, on every prompt.
- Session: `session-261224-172418-oc68`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 58 model calls. Started from the command line; listed in WebStorm under Agent Sessions as "Teach the First Prompt Without Penalties".
- Files it changed: `src/engine/round.ts` (+22, -7) and `tests/round.test.ts` (+143, -1). Nothing else.
- Checked afterwards: before committing, the change was opened in JetBrains Air's Code Review in WebStorm and the differences in `round.ts` were stepped through (the new option, its default, `start()`, and the wrong-press branch were on screen; the whole diff was also read from git). "All Tests" was then run from WebStorm: 274 passed. Committed unchanged.
- Used afterwards by Claude Code, in the next commit: the game turns the option on for a visitor's round (not for the demo, the drill, practice or the soak test), writes "Start here. Press" beside the lit keys, says once after that answer how the rest of the round works, and leaves the shown prompt out of the day's per-prompt counts.

Prompt:

> A first-time visitor at a booth should understand the game from the first prompt, with no tutorial. Today the answer lights up only after two seconds. Add an option to the round engine that shows the answer of the very first prompt of a round straight away, as a taught prompt, without punishing the player for it.
>
> Read src/engine/round.ts and tests/round.test.ts first.
>
> Change in src/engine/round.ts:
> 1. RoundConfig gets `teachFirst: boolean`, with a one-line comment. DEFAULT_ROUND.teachFirst is false, so every existing test keeps passing unchanged.
> 2. PromptRecord gets an optional field `taught?: true`. It is set only on the record of a taught prompt that was answered correctly. No other record has the key at all (do not write `taught: false` or `taught: undefined`).
> 3. When teachFirst is true and `once` is false, the first prompt of the round (and only that one) is taught:
>    a. start(now) returns two events, in this order: the 'prompt' event and a 'hint' event for the same entry. `current.hintShown` is true from the start. tick() never emits a second 'hint' for it.
>    b. A correct answer gives a record with outcome 'hinted', `taught: true`, and the same points a hinted answer gets today (HINTED_POINTS times the tier factor, rounded). The streak stays 0. The 'hit' event is emitted as usual.
>    c. A wrong press on the taught prompt costs no life and is not added to the round's total of wrong presses (RoundSummary.wrong). It still emits a 'wrong' event (with livesLeft unchanged), still counts in that record's own `wrong` field, and still starts the wrongLockMs pause. It can never end the round.
>    d. If nobody answers it, it is skipped after skipAfterMs exactly as today: outcome 'skipped', no `taught` key, and the skip grace applies.
>    e. For a sequence ('seq') entry the steps work as they do today; only the points, the record and the wrong-press rule above differ.
> 4. When teachFirst is true and `once` is true, nothing changes: no prompt is taught.
> 5. RoundSummary keeps its shape. In summary():
>    a. `hinted` does not count taught records.
>    b. `slowest` never contains a taught record. If the same entry comes up again later in the round and gets a normal record, that later record may be in `slowest` as today.
>    c. `records` still contains every record, the taught one included, in order.
>    d. `hits`, `skipped`, `bestStreak`, `medianMs` and `score` are computed as today (the taught answer's points are part of the score).
> 6. From the second prompt on, the round behaves exactly as it does today.
>
> Keep the engine free of timers, clocks and DOM, as .junie/AGENTS.md says.
>
> Tests, added to tests/round.test.ts in a new describe block ("a taught first prompt"), using the helpers already in that file where they fit. Cover at least: start() returning prompt then hint; no second hint from tick(); the record, points and streak of a correct answer on the taught prompt for a chord entry and for a sequence entry; the second prompt giving normal speed points and a streak of 1; a wrong press on the taught prompt (no life lost, summary().wrong is 0, the record's wrong is 1, the round goes on, a press inside wrongLockMs is ignored); three wrong presses on the taught prompt not ending a round with lives: 3; a taught prompt left to time out; summary().hinted and summary().slowest leaving the taught record out while summary().records keeps it; `once: true` with teachFirst: true teaching nothing; and teachFirst: false behaving as before.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/round.ts and tests/round.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

## 16. A score to beat, set by booth staff (24 December 2026)

- Why: at a booth, staff often put up a score for visitors to chase: a guest's, a team member's, or a round number. The game ships no names; staff type one at their own event.
- Session: `session-261224-175526-1tyl`, model `junie-lite/gpt-6-luna` (free Junie Lite plan), 34 model calls. Started from the command line; listed in WebStorm under Agent Sessions as "Add Booth Score Targets and Pure Display Helpers".
- Files it changed: `src/settings.ts` (+19, -2), `tests/settings.test.ts` (+32, -1), and two new files, `src/target.ts` (43 lines) and `tests/target.test.ts` (83 lines). Nothing else.
- Checked afterwards: before committing, the change was opened in JetBrains Air's Code Review in WebStorm; the differences in `settings.ts` were stepped through and `settings.test.ts` was opened (the two new files, which the review lists as unversioned, were read in full from the working tree, `withTarget` and its tie rule line by line). "All Tests" was then run from WebStorm: 286 passed. Committed unchanged.
- Used afterwards by Claude Code, in the next commit: the start screen shows the score to beat, the result says how far the player was from it, the list of today's best and the second-screen board show it as a marked line where it ranks, the board counts who beat it today, and the staff page has the two fields.

Prompt:

> At a booth, staff often put up a score for visitors to beat: a guest's score, a team member's, or just a round number. Add that to the booth settings, and add the small pure functions the screens will use for it. The screens themselves are not part of this task.
>
> Read src/settings.ts, tests/settings.test.ts and src/store.ts first.
>
> 1. In src/settings.ts:
>    a. BoothSettings gets two fields, each with a one-line comment, placed after `drill`:
>       `targetName: string` (who set the score to beat; may be empty) and `targetScore: number` (0 means there is no score to beat).
>    b. DEFAULT_SETTINGS: targetName '' and targetScore 0.
>    c. LIMITS gets `targetName: 12` and `targetScore: [0, 99999]`.
>    d. cleanSettings cleans them the way the fields around them are cleaned: targetName with the existing `text` helper and its limit, targetScore with the existing `clamp` helper and its limits. The name is kept even when the score is 0.
>    e. withQuery: `?target=3200` overrides targetScore and `?targetname=ZED` overrides targetName for one visit. Add both to the comment above withQuery.
>
> 2. A new file src/target.ts with named exports only, no DOM, no storage:
>    a. `interface Target { name: string; score: number }`
>    b. `targetOf(settings: Pick<BoothSettings, 'targetName' | 'targetScore'>): Target | null`
>       Returns null when targetScore is 0 or less. Otherwise the score and the name; an empty name becomes 'The house'.
>    c. `startLine(target: Target): string`
>       'Score to beat: ZED, 3,200'. Numbers in every function of this file are written with toLocaleString('en-US').
>    d. `targetLine(target: Target, score: number): string`, the sentence for the result screen:
>       score above the target: 'You beat ZED by 150.'
>       score equal to the target: 'You tied ZED. One more point beats it.'
>       score below the target: '1,200 short of ZED.'
>    e. `type BoardLine<T> = { kind: 'player'; row: T; place: number } | { kind: 'target'; target: Target }`
>       `withTarget<T extends { score: number }>(rows: readonly T[], target: Target | null): BoardLine<T>[]`
>       `rows` are already in board order (highest score first) and their order is kept. Every row becomes a 'player' line with place 1, 2, 3 and so on. With a target, one 'target' line is added: after every row whose score is above the target's, and before the first row whose score is equal to or below it (a tie has not beaten it). With no rows the result is just the target line. With target null there are only player lines. The input array is not changed.
>    f. `beatenBy<T extends { score: number }>(rows: readonly T[], target: Target): number`
>       How many rows have a score above the target's.
>
> 3. Tests:
>    a. tests/settings.test.ts: defaults; cleaning of both fields (text trimmed and cut to 12 characters, a non-string name becoming '', a score below 0 or above 99999 or not a number); the name kept when the score is 0; both address overrides; saving and loading keeps them.
>    b. A new tests/target.test.ts covering every function above, including: a negative or zero score giving null; the empty-name fallback; thousands separators in all three sentences and in startLine; the tie sentence; withTarget with the target above everyone, between rows, tied with a row (the target line comes before the tied row), below everyone, with no rows, and with target null; places counting players only; the input array left unchanged; beatenBy with ties not counted.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/settings.ts, src/target.ts, tests/settings.test.ts and tests/target.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

## 17. Rude callsigns kept off the public board (24 December 2026)

- Why: a visitor's callsign is shown on a second screen at the booth. Until now any twelve letters went up.
- Sessions: `session-261224-180131-j0ue` (25 model calls, listed in WebStorm as "Add Callsign Filtering and Configurable Banned Names") and `session-261224-180318-nfvq` (22 model calls, "Refine callsign filtering and add regression tests"), model `junie-lite/gpt-6-luna` (free Junie Lite plan). Both started from the command line.
- Why two prompts: Junie's first version did what the first prompt said. Trying it on ordinary names before committing showed the prompt's own rules were too strict: number names (717, PLAYER 455) were refused because their digits were read as letters, and ANNA L was refused because of the joined spelling. The second prompt changed those two rules; the fault was in the specification, not in Junie's code.
- Files it changed: two new files, `src/callsign.ts` (50 lines) and `tests/callsign.test.ts` (88 lines), plus `src/settings.ts` (+20) and `tests/settings.test.ts` (+24, -1). Nothing else.
- Checked afterwards: 26 names were run through the function from the command line after each session; the change was then opened in JetBrains Air's Code Review in WebStorm (`callsign.ts` on screen in full, the differences in `settings.ts` stepped through to `cleanBannedNames`), and "All Tests" was run from WebStorm: 301 passed. Committed unchanged.
- Used afterwards by Claude Code, in the next commit: the callsign screen passes what was typed through `safeName`, so an empty or refused name becomes a random callsign with no message, and the staff page has a field for extra words.
- Limits: a short built-in English list. It misses words, and it refuses a few real names that contain one (SCUNTHORPE, MATSUSHITA); those players get a random callsign.

First prompt:

> A visitor's callsign is shown on the booth's public board, on a second screen. A rude one must not get there. Add a small, pure module that decides whether a typed name is acceptable, and a booth setting that lets staff add their own words. The screens are not part of this task.
>
> Read src/settings.ts, tests/settings.test.ts and the functions cleanName and randomCallsign in src/main.ts first (do not change src/main.ts).
>
> 1. A new file src/callsign.ts with named exports only, no DOM, no storage, no randomness of its own:
>
>    a. `NAME_LIMIT = 12`
>    b. `cleanName(value: string): string`: uppercase, every character other than A to Z, 0 to 9, space, underscore and hyphen removed, trimmed, cut to NAME_LIMIT characters. (The same rule src/main.ts uses today.)
>    c. `fold(text: string): string`: uppercase; then 0 becomes O, 1 becomes I, 3 becomes E, 4 becomes A, 5 becomes S, 7 becomes T, 8 becomes B; then everything that is not A to Z is dropped (so spaces, underscores, hyphens and the other digits disappear).
>    d. Two word lists, exported as readonly arrays:
>       `ANYWHERE`: 'FUCK', 'SHIT', 'BITCH', 'CUNT', 'NIGGER', 'NIGGA', 'FAGGOT', 'WHORE', 'PUSSY', 'DICKHEAD', 'ASSHOLE', 'BASTARD', 'HITLER', 'PENIS', 'VAGINA', 'WANKER', 'SLUT', 'RETARD', 'TWAT', 'JIZZ', 'KKK'
>       `WHOLE`: 'ASS', 'COCK', 'FAG', 'CUM', 'TIT', 'TITS', 'SEX', 'RAPE', 'RAPIST', 'ANAL', 'ANUS', 'HOE', 'PISS', 'KYS', 'NIG', 'NAZI', 'PORN', 'PORNO', 'PEDO'
>       A word in ANYWHERE is refused wherever it appears inside a name. A word in WHOLE is refused only when it is the whole name or a whole part of it, because it is also a piece of ordinary names (CLASSIC, PEACOCK, GRAPE, TORPEDO, BENAZIR, THERAPIST, NIGEL, SUSSEX).
>    e. `isRude(name: string, extra: readonly string[] = []): boolean`
>       Work from these forms of the name:
>       - `joined`: fold(name).
>       - `parts`: the name split on spaces, underscores and hyphens, each part folded, empty parts dropped.
>       - For any folded text there are three spellings to test: the text itself; the text with every run of the same letter cut to one letter (FUUUCK becomes FUCK); and the text with every run of the same letter longer than two cut to two letters (ASSSS becomes ASS). The word lists themselves are never changed.
>       The name is rude when:
>       - any spelling of `joined` contains a word of ANYWHERE, or contains one of the `extra` words (each extra word is folded first; an extra word that folds to fewer than 3 letters is ignored); or
>       - any spelling of `joined`, or any spelling of any part, is equal to a word of WHOLE.
>       An empty name is not rude.
>    f. `safeName(typed: string, extra: readonly string[], fallback: () => string): string`
>       Returns cleanName(typed) when that is not empty and not rude; otherwise the result of fallback(). fallback is called at most once and only when needed.
>
> 2. In src/settings.ts:
>    a. BoothSettings gets `bannedNames: string[]` with a one-line comment (extra words staff do not want in a callsign), placed after `targetScore`.
>    b. DEFAULT_SETTINGS.bannedNames is [].
>    c. LIMITS gets `bannedNames: 50`.
>    d. cleanSettings: anything that is not an array becomes []. Each item that is a string is uppercased and every character other than A to Z is removed; it is kept if it then has 3 to 12 letters. Repeats are dropped, order is kept, and at most 50 words are kept. Items that are not strings are dropped.
>    e. No address override for it.
>
> 3. Tests:
>    a. A new tests/callsign.test.ts covering every function. For isRude include at least: plain words from both lists; lower case; digits standing for letters (5H1T, A55, N1GGA); letters spread out with spaces, underscores or hyphens (F U C K, A-S-S); stretched letters (FUUUCK, SHIIIT, ASSSS, BITTCH); a word of ANYWHERE inside a longer name; and that each of these is accepted: CLASSIC, PEACOCK, GRAPE, TORPEDO, BENAZIR, THERAPIST, NIGEL, SUSSEX, PASS, AS, NIGER, HANCOCK, DOCUMENT, ANALYST, SHOE, TITAN, GWILL, ADA, PLAYER 1, the empty string. Extra words: matched anywhere, folded, shorter than 3 letters ignored. For safeName: a good name is returned cleaned and fallback is not called; an empty name and a rude name give the fallback, called once.
>    b. tests/settings.test.ts: the default, the cleaning rules above (non-array, non-string items, lower case, punctuation removed, too short, too long, repeats, more than 50), and that saving and loading keeps the list.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/callsign.ts, tests/callsign.test.ts, src/settings.ts and tests/settings.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

Second prompt:

> The uncommitted src/callsign.ts from the last task follows its specification, but trying it on ordinary names showed two rules of that specification refuse harmless names: a name made of numbers (717, 455, 7175, PLAYER 717, TEAM 455) is refused because its digits are read as letters, and ANNA L is refused because the joined name with doubled letters cut to one spells a WHOLE word. Change isRude in src/callsign.ts as follows, and nothing else in that file.
>
> 1. Parts without a letter are not read at all. Split the name on spaces, underscores and hyphens as before; drop every part that contains no letter A to Z (upper or lower case) before folding. `parts` is what is left, folded. `joined` is now those remaining parts joined together (not the fold of the whole name). So 717, 455 and 7 1 7 have no parts and are not rude, PLAYER 717 is judged as PLAYER, and F U C K, A-S-S, A55 and 5H1T are judged as before.
> 2. For the WHOLE list, `joined` is tested in two spellings only: as it is, and with every run of the same letter longer than two cut to two. The spelling with every run cut to one letter is no longer used for `joined` against WHOLE. Each part is still tested in all three spellings against WHOLE, and `joined` is still tested in all three spellings against ANYWHERE and the extra words.
>
> In tests/callsign.test.ts add tests that these are accepted: 717, 455, 7175, PLAYER 717, TEAM 455, 7 1 7, ANNA L, 1337, 2026; and that these are still refused: A55, 5H1T, T1T, F U C K, A-S-S, ASSSS, TITT, PLAYER A55, TEAM 5H1T. Keep the existing tests; change one only if the new rules make it wrong, and say so in your summary.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/callsign.ts and tests/callsign.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

## 18. A warm-up at the start of a round, and a two-key level (24 December 2026)

- Why: the brief asks for "simple controls that anyone can understand instantly", and 25 of the 59 macOS prompts in the IDE deck need three keys at once. A visitor's first seconds should not be one of those, and staff at a general-crowd event should be able to leave them out.
- Session: `session-261224-202759-5otq` (53 model calls, listed in WebStorm as "Add Simple-Prompt Warm-Up and Difficulty Settings"), model `junie-lite/gpt-6-luna`.
- Files it changed: two new files, `src/engine/simple.ts` (31 lines) and `tests/simple.test.ts` (91 lines), plus `src/engine/round.ts` (+12, -1), `src/settings.ts` (+7, -1), `tests/round.test.ts` (+81) and `tests/settings.test.ts` (+20). Nothing else.
- Checked afterwards: `warmUpFirst` was run from the command line on both real decks and both keymaps over 300 shuffles each (the first three prompts were two-key ones every time, no entry lost or repeated), and the first prompt of 2,000 rounds was counted to see that it still varies (ten different shortcuts, 188 to 236 times each). The change was then opened in JetBrains Air's Code Review in WebStorm (the five differences in `round.ts` and the differences in `settings.ts` stepped through, `round.test.ts` opened), and "All Tests" was run from WebStorm: 317 passed. Committed as Junie wrote it.
- Used afterwards by Claude Code, in the next commit: every round asks for a warm-up of three, the game leaves out prompts that are not simple when the level is "Two keys at most", and the staff page has the Level choice. Scripted rounds in a headless browser then showed: with every shortcut on, two keys at most in the first three prompts and 11 three-key prompts among 40; at the two-key level (from the address and saved on the staff page) no prompt of 40 over two keys on the IDE deck and none of 14 on the Arena deck; 0 page errors.
- Limits: both levels share one board, and the two-key level has fewer of the higher-scoring prompts, so staff should pick a level before the day starts. At that level the IDE deck asks 34 of its 59 macOS prompts (33 of 64 on Windows) and the Arena deck 12 of 30.

Prompt:

> The organisers ask for "simple controls that anyone can understand instantly". Many prompts in the decks need three keys at once. Two changes make the start of a round gentle, and let booth staff keep a whole round gentle for a general crowd: a warm-up at the start of every round, and a level setting. This task adds the pure parts; the screens are not part of it.
>
> Read src/engine/types.ts, src/engine/round.ts (promptOrder, RoundConfig, DEFAULT_ROUND and the place where the round's queue is filled), tests/round.test.ts, src/settings.ts and tests/settings.test.ts first.
>
> 1. A new file src/engine/simple.ts with named exports only:
>    a. `isSimple(binding: Binding): boolean`. True for: a chord with at most one of meta, ctrl, alt and shift held (so one key alone, or one modifier and a key); any double tap; a sequence of at most two codes. False for everything else.
>    b. `simpleOnly<T extends { keys: Binding }>(entries: readonly T[]): T[]`. The entries whose `keys` is simple, in their original order. Only `keys` is looked at, not `also`.
>    c. `warmUpFirst<T extends { keys: Binding }>(order: readonly T[], count: number): T[]`. Returns a new array in which the first `count` simple entries of `order` (taken in the order they appear) come first, followed by every other entry in its original order. If there are fewer simple entries than `count`, all of them lead. A `count` that is zero, negative or not a finite number returns a copy of `order` unchanged; a fractional count is rounded down. The input array is never changed, and the result always has exactly the same entries as the input.
>
> 2. In src/engine/round.ts:
>    a. RoundConfig gets `warmUp: number` with a one-line comment: how many prompts at the start of a round are simple ones when the deck has them. DEFAULT_ROUND.warmUp is 0, so every existing test keeps passing unchanged.
>    b. The first time a round fills its queue, and only when `once` is false, the order from promptOrder is passed through warmUpFirst with the config's warmUp. Every later refill in the same round uses promptOrder alone, exactly as today. With `once` true nothing changes.
>    c. Nothing else in the round changes: scoring, the taught first prompt, the rule that the same entry is not asked twice in a row, lives and timing all stay as they are.
>
> 3. In src/settings.ts:
>    a. BoothSettings gets `level: 'all' | 'simple'` with a one-line comment (which prompts are asked: every shortcut in the deck, or only those with one key or one modifier and a key), placed after `deck`.
>    b. DEFAULT_SETTINGS.level is 'all'. cleanSettings keeps 'simple' and turns anything else into 'all'.
>    c. withQuery: `?level=simple` or `?level=all` overrides it for one visit. Add it to the comment above withQuery.
>
> 4. Tests:
>    a. A new tests/simple.test.ts for the three functions: chords with zero, one, two and three modifiers; a double tap; sequences of one, two and three codes; simpleOnly keeping order and ignoring `also`; warmUpFirst with enough simple entries, with too few, with none, with count 0, a negative count, NaN, Infinity and 2.7, with an order that already starts with simple entries, and that the input is unchanged and no entry is lost or repeated.
>    b. tests/round.test.ts, a new describe block "a warm-up": with warmUp 3 and a deck that mixes simple and three-key entries in every tier, the first three prompts of the round are simple; with warmUp 0 the order is the same as promptOrder gives today for the same seed; the prompts after the warm-up contain every other entry exactly once before the deck repeats; after the deck has been gone through once, the refill is not warmed up (it equals what promptOrder alone gives at that point for the same random stream, or show it by a deck where tier 1 has no simple entry: the first prompt after the refill is a tier 1 entry); with `once` true the given order is kept; warmUp together with teachFirst: the taught first prompt is a simple one.
>    c. tests/settings.test.ts: the default, cleaning (a wrong value, a wrong type), the address override both ways, and saving and loading.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/simple.ts, src/engine/round.ts, src/settings.ts, tests/simple.test.ts, tests/round.test.ts and tests/settings.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

## 19. Keyboards that are not US: the letter printed on the key counts (24 December 2026)

- Why: the game matched a press by its position on a US keyboard. On a German or Czech keyboard the key printed Z sits where a US keyboard has Y, so pressing Z for Undo counted as wrong; a French keyboard moves A, Q, W, Z and M. The IDE itself goes by the letter, and so should a game that teaches its shortcuts.
- Session: `session-261224-205638-16ym` (27 model calls, listed in WebStorm as "Implement Keyboard Layout Detection and Translation Module"), model `junie-lite/gpt-6-luna`.
- Files it changed: two new files, `src/engine/layout.ts` (146 lines) and `tests/layout.test.ts` (192 lines). Nothing else.
- Checked afterwards: the module was run from the command line on five key tables typed out from the printed layouts (US, German, French, Dvorak, Russian), both as a full table and learnt one press at a time: every printed letter came out as its deck letter, the key to light was the right one, a stored US keyboard swapped for a German one was picked up after one press of Z, and an Option chord or a dead key taught nothing. The two files were then opened in JetBrains Air's Code Review in WebStorm, and "All Tests" was run from WebStorm: 343 passed. Committed as Junie wrote it.
- Used afterwards by Claude Code, in the next commit: `src/keys.ts` asks the browser for the layout where it tells (Chrome, Edge), learns it from every real key press elsewhere and remembers it on the machine; the game translates each press, leaves out shortcuts on punctuation keys the keyboard has elsewhere, reprints the on-screen keyboard and lights the right key; the staff page says which layout it has seen and uses it in the keyboard check.
- Then tried in the real game with key events as each keyboard sends them (the key's position as `code`, the letter it types as `key`, sent through the browser's own input channel): seven rounds on US, German and French keys, with the layout learnt and with the browser telling it, on both decks. 0 wrong presses and 0 page errors; every prompt on a moved letter was a hit; the on-screen keyboard reprinted itself when the layout became known.
- Limits: not tried on a physical German or French keyboard. In a browser that does not report the layout (Firefox, Safari, Brave) the game assumes US until a moved letter has been pressed on that machine, so the first round there could still ask for a punctuation shortcut (closed by task 20). Shortcuts on punctuation keys are left out on other layouts (4 of 59 on macOS, 2 of 64 on Windows) instead of being translated. A layout with no Latin letters is played by position.

Prompt:

> The game matches a press by KeyboardEvent.code, which names a key by its position on a US keyboard. On a German or Czech keyboard (QWERTZ) the key printed Z sends code KeyY, so a visitor who presses Z for Undo is told it is wrong; a French keyboard (AZERTY) moves A, Q, W, Z and M. The deck's codes should mean "the key that types this letter". This task adds a small pure module that works out which letter each key types and translates between the two; the screens and the key handler are not part of it.
>
> Read src/engine/types.ts and src/engine/input.ts first, and tests/input.test.ts for the style of the tests.
>
> Create src/engine/layout.ts with named exports only, no DOM and no browser globals:
>
> 1. `export type KeyLayout = ReadonlyMap<string, string>`: KeyboardEvent.code to the lower-case character that key types with no modifier.
>
> 2. Two private sets of codes. LETTER_CODES: KeyA to KeyZ. PUNCTUATION_CODES: Minus, Equal, BracketLeft, BracketRight, Backslash, Semicolon, Quote, Backquote, Comma, Period, Slash. Digits and every other key are never translated.
>
> 3. Three exported tables:
>    a. `US_LAYOUT`: the 26 letter codes to their own letters, and the 11 punctuation codes to - = [ ] \ ; ' ` , . /
>    b. `QWERTZ_LAYOUT`: the 26 letter codes only, as US but KeyY types z and KeyZ types y. No punctuation entries.
>    c. `AZERTY_LAYOUT`: letters only: KeyQ types a, KeyA types q, KeyW types z, KeyZ types w, Semicolon types m, every other letter code except KeyM types its own letter, and KeyM has no entry (it types a comma there). No other punctuation entries.
>
> 4. `learn(evidence: KeyLayout, press: { code: string; key: string; alt: boolean }): KeyLayout`. One real key press as evidence. It counts only when `alt` is false, `key` is exactly one character a to z or A to Z, and `code` is in LETTER_CODES or PUNCTUATION_CODES. Then the result is a new map in which `code` holds the lower-cased letter and no other code holds that same letter. When the press does not count, or `code` already holds that letter, return the very same map object that was passed in, so a caller can tell by identity that nothing changed. Never change the map passed in.
>
> 5. `resolveLayout(evidence: KeyLayout): KeyLayout`. The first of US_LAYOUT, QWERTZ_LAYOUT, AZERTY_LAYOUT (in that order) that holds, for every entry of the evidence, the same letter for that code; that table object itself is returned. Empty evidence therefore gives US_LAYOUT. If none of the three agrees, return a new map: US_LAYOUT with each evidence entry written over it, and with any other code that held the same letter removed.
>
> 6. `fromLayoutMap(entries: Iterable<readonly [string, string]>): KeyLayout`. For what a browser's navigator.keyboard.getLayoutMap() gives. Keeps only entries whose code is in LETTER_CODES or PUNCTUATION_CODES and whose value is exactly one character; the value is lower-cased. Everything else is dropped.
>
> 7. `logicalCode(code: string, layout: KeyLayout): string`. If the layout holds a letter a to z for `code`, the result is 'Key' and that letter in upper case; otherwise `code` unchanged. Example: with QWERTZ_LAYOUT, KeyY gives KeyZ; with AZERTY_LAYOUT, Semicolon gives KeyM and KeyM gives KeyM (no entry); Digit1, Enter and F6 are always unchanged.
>
> 8. `physicalCode(code: string, layout: KeyLayout): string`. The other direction, for lighting up the right key: if `code` is in LETTER_CODES, the code in the layout that holds that letter, or `code` itself if no code holds it. Any other code is returned unchanged. Example: with QWERTZ_LAYOUT, KeyZ gives KeyY; with AZERTY_LAYOUT, KeyM gives Semicolon.
>
> 9. `typable(binding: Binding, layout: KeyLayout): boolean`. Whether a prompt can be asked on this keyboard. Look at the binding's codes (a chord's `code`, every code of a sequence, none for a double tap). The binding is typable unless one of its codes is in PUNCTUATION_CODES and the layout does not hold for that code exactly the character US_LAYOUT holds. So everything is typable on US_LAYOUT, and on QWERTZ_LAYOUT a chord on Slash is not typable while chords on KeyZ, Digit1, Enter or F6 are.
>
> 10. `layoutName(layout: KeyLayout): 'US' | 'QWERTZ' | 'AZERTY' | 'other'`. Compares letters only: 'US' if every one of the 26 letter codes holds its own letter; 'QWERTZ' if every entry of QWERTZ_LAYOUT is held with the same letter; 'AZERTY' if every entry of AZERTY_LAYOUT is held with the same letter and KeyM does not hold m; otherwise 'other'.
>
> 11. `cleanEvidence(input: unknown): KeyLayout`. For evidence read back from storage: if `input` is a plain object, take its entries in order and feed each through `learn` (as code, key, alt false), starting from an empty map, skipping values that are not strings. Anything else gives an empty map.
>
> Create tests/layout.test.ts covering every export. Include at least: the three tables' sizes and their differing keys; learn with a counting press, with alt held, with a digit, a symbol, a two-character key such as 'Dead' or 'Enter', an upper-case letter, a code outside both sets, a repeat of what is already known (same object back), and a letter moving from one code to another (the old code loses it); resolveLayout with empty evidence, with only keys that all three tables share (US), with KeyY typing z (QWERTZ, the table object itself), with KeyQ typing a (AZERTY), with Semicolon typing m (AZERTY), and with a Dvorak-like press (KeyS typing o: a new map where KeyS types o, KeyO no longer types o, and KeyA still types a); fromLayoutMap dropping digits, long values and unknown codes and lower-casing; logicalCode and physicalCode on all three tables including the examples above, and that physicalCode(logicalCode(code)) gives back the code for every letter code of QWERTZ_LAYOUT and every code of AZERTY_LAYOUT; typable for a chord, a sequence and a double tap on each table; layoutName for the three tables, for a full German map built with fromLayoutMap (letters as QWERTZ plus punctuation such as BracketLeft typing ü), and for the Dvorak-like map ('other'); cleanEvidence with an object, with non-string values, with null, an array and a string.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/layout.ts and tests/layout.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.

## 20. Punctuation shortcuts wait until the keyboard is known (24 December 2026)

- Why: task 19 left one gap, written down in its limits: where the browser does not report the layout, the first round on a machine could ask for a shortcut on a punctuation key before the game knew whether that key is where a US keyboard has it.
- Session: `session-261224-211408-gf6g` (47 model calls, listed in WebStorm as "Defer prompts until keyboard layout is certain"), model `junie-lite/gpt-6-luna`.
- Files it changed: `src/engine/layout.ts` (+7), `src/engine/round.ts` (+22, -3), `tests/layout.test.ts` (+16) and `tests/round.test.ts` (+154, -1; the one changed line is an existing test that gained a check). Nothing else.
- Checked afterwards: 600 rounds of 150 prompts each (both decks, with and without the warm-up, seeds 1 to 150) were played from the command line on the code before and after the change with the default setting, and every round asked the same prompts in the same order. The change was then opened in JetBrains Air's Code Review in WebStorm (the difference in `layout.ts` and the six in `round.ts` stepped through), and "All Tests" was run from WebStorm: 360 passed. Committed as Junie wrote it.
- Used afterwards by Claude Code, in the next commit: a round asks `askableNow` before each prompt, which holds back shortcuts on punctuation keys until the browser has reported the layout or the presses leave one answer; the staff page says "not known yet" until then.
- Then the seven rounds of task 19 were played again with key events as US, German and French keyboards send them: with the layout unknown at the start, no punctuation shortcut was asked on German or French keys in the whole round (0 of 95 prompts), and on US keys they came back later in the round, after the layout was certain. 0 wrong presses, 0 page errors.
- Limits: on a US keyboard in a browser that does not report the layout, the 4 punctuation shortcuts (2 on Windows) are missing from the first pass through the deck on a machine's first round. Still not tried on a physical German or French keyboard.

Prompt:

> Task 19 added src/engine/layout.ts. One gap is left: in a browser that does not report the keyboard layout, the game learns it from key presses, and until it has, a round can ask for a shortcut on a punctuation key (Slash, BracketLeft) that sits somewhere else on a German or French keyboard. Two small pure additions let the game hold such prompts back until the layout is certain. The screens and the key handler are not part of this task.
>
> Read src/engine/layout.ts, tests/layout.test.ts, src/engine/round.ts (RoundConfig, DEFAULT_ROUND, promptOrder, nextPrompt and the warm-up from task 18) and tests/round.test.ts first.
>
> 1. In src/engine/layout.ts add `export function certain(evidence: KeyLayout): boolean`. It is true when at most one of US_LAYOUT, QWERTZ_LAYOUT and AZERTY_LAYOUT holds, for every entry of the evidence, the same letter for that code. So: empty evidence is not certain (all three agree); KeyE typing e is not certain (all three agree); KeyY typing y is not certain (US and AZERTY agree); KeyZ typing z is certain (only US); KeyY typing z is certain (only QWERTZ); KeyQ typing a is certain (only AZERTY); KeyY typing y together with KeyA typing a is certain (only US); a Dvorak-like KeyS typing o is certain (none agrees). Do not change anything else in that file.
>
> 2. In src/engine/round.ts:
>    a. RoundConfig gets `askable: (entry: DeckEntry) => boolean` with a one-line comment: whether a prompt may be asked right now; it is called again each time a prompt is drawn, because the answer can change during a round. DEFAULT_ROUND.askable returns true for every entry.
>    b. When a round that is not in `once` mode fills its queue (the first time and every refill), the order is made from the entries for which `askable` is true at that moment; if that leaves none, from all entries. The warm-up of the first queue works on that order as before.
>    c. When a round that is not in `once` mode draws its next prompt, after the existing step that avoids the same prompt twice in a row: while the entry drawn is not askable and the queue still has entries, drop it and draw the next one. A dropped entry is not recorded and does not count as a prompt. If the last entry of the queue is not askable either, fill the queue again by rule b and use its first entry, whatever `askable` says about it, so a round can never get stuck or loop.
>    d. In `once` mode `askable` is never called and nothing changes.
>    e. With the default `askable` the prompts of a round, for any seed, are exactly the ones asked today: no extra call to the random function, no change of order. Scoring, lives, timing, the taught first prompt and the warm-up are untouched.
>
> 3. Tests:
>    a. tests/layout.test.ts: `certain` for each of the cases listed in point 1.
>    b. tests/round.test.ts, a new describe block "prompts that may not be asked": a deck of six entries of which two are never askable is played for twelve prompts and those two never appear while each of the other four appears; a predicate that turns false for an entry after the queue was filled (a flag flipped between two answers) keeps that entry from being drawn in the same pass; a predicate that turns true again lets the entry come back after the next refill; a predicate that is false for every entry still gives a prompt and the round goes on; `once` mode asks the given entries in the given order even if the predicate is false for all of them, and never calls it; with the default predicate, the first twelve prompts for seeds 1, 2 and 3 are the same as promptOrder gives for the same seed (compare ids over the first pass of the deck); a warm-up of two with a predicate that refuses one simple entry opens on two other simple entries.
>
> Follow .junie/AGENTS.md. Do not change any file other than src/engine/layout.ts, src/engine/round.ts, tests/layout.test.ts and tests/round.test.ts. Finish only when `pnpm test` and `pnpm typecheck` both pass.
