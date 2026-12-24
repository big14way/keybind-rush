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
