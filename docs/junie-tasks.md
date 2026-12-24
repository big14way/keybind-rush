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
