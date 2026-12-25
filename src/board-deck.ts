// Which deck the second screen shows.
//
// A booth runs the deck staff chose, so that is the default. But a round can be started on the other
// deck from the game's address (`?deck=arena`), and its score would then never be seen on the board.
// So the board follows the deck that was played last, as long as that round ended after staff last
// saved the setup. An address of its own (`board.html?deck=arena`) pins the board to one deck.

import { dayOf, type ScoreRow } from './store.ts';

export type DeckId = 'ide' | 'arena';

const isDeck = (value: unknown): value is DeckId => value === 'ide' || value === 'arena';

export function boardDeck(
  asked: string | null,
  scores: readonly Pick<ScoreRow, 'deck' | 'at'>[],
  now: number,
  setting: DeckId,
  setupSavedAt: number,
): DeckId {
  if (isDeck(asked)) return asked;
  const today = dayOf(now);
  let newest: Pick<ScoreRow, 'deck' | 'at'> | null = null;
  for (const score of scores) {
    if (!isDeck(score.deck) || score.at <= setupSavedAt || dayOf(score.at) !== today) continue;
    if (newest === null || score.at > newest.at) newest = score;
  }
  return newest !== null && isDeck(newest.deck) ? newest.deck : setting;
}
