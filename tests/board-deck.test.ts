import { describe, expect, it } from 'vitest';
import { boardDeck } from '../src/board-deck.ts';

const NOON = new Date(2026, 11, 25, 12, 0, 0).getTime();
const HOUR = 3_600_000;

describe('boardDeck', () => {
  it('shows the staff setting when nothing was played today', () => {
    expect(boardDeck(null, [], NOON, 'ide', 0)).toBe('ide');
    expect(boardDeck(null, [], NOON, 'arena', 0)).toBe('arena');
    expect(boardDeck(null, [{ deck: 'arena', at: NOON - 30 * HOUR }], NOON, 'ide', 0)).toBe('ide');
  });

  it('follows the deck of the newest score of the day', () => {
    const scores = [
      { deck: 'ide', at: NOON - 3 * HOUR },
      { deck: 'arena', at: NOON - HOUR },
    ];
    expect(boardDeck(null, scores, NOON, 'ide', 0)).toBe('arena');
    expect(boardDeck(null, [...scores, { deck: 'ide', at: NOON - 60_000 }], NOON, 'ide', 0)).toBe('ide');
  });

  it('goes back to the staff setting once the setup is saved after that round', () => {
    const scores = [{ deck: 'ide', at: NOON - 3 * HOUR }];
    expect(boardDeck(null, scores, NOON, 'arena', NOON - HOUR)).toBe('arena');
    expect(boardDeck(null, [...scores, { deck: 'ide', at: NOON - 60_000 }], NOON, 'arena', NOON - HOUR)).toBe('ide');
  });

  it('is pinned by a deck in its own address', () => {
    const scores = [{ deck: 'ide', at: NOON - HOUR }];
    expect(boardDeck('arena', scores, NOON, 'ide', 0)).toBe('arena');
    expect(boardDeck('ide', [{ deck: 'arena', at: NOON - HOUR }], NOON, 'arena', 0)).toBe('ide');
  });

  it('ignores a deck name it does not know, in the address and in a stored score', () => {
    expect(boardDeck('chess', [], NOON, 'arena', 0)).toBe('arena');
    expect(boardDeck(null, [{ deck: 'chess', at: NOON - HOUR }], NOON, 'ide', 0)).toBe('ide');
  });
});
