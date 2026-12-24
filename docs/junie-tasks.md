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
