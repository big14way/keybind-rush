import { describe, expect, it } from 'vitest';
import { DECKS, type DeckId } from '../src/decks/index.ts';
import { rankFor, RANK_TITLES } from '../src/rank.ts';

const decks = ['ide', 'arena'] as const;

function expectRank(deck: DeckId, fromMemory: number, seconds: number, level: 0 | 1 | 2 | 3 | 4, toNext: number | null) {
  const titles = RANK_TITLES[deck];
  expect(rankFor(deck, fromMemory, seconds)).toEqual({
    level,
    title: titles[level],
    toNext,
    nextTitle: level === 4 ? null : titles[level + 1],
  });
}

describe('rankFor', () => {
  it('uses the exact titles for both decks', () => {
    expect(RANK_TITLES).toEqual({
      ide: ['Mouse Regular', 'Hint Reader', 'Shortcut Learner', 'Keyboard Regular', 'Keymap Native'],
      arena: ['Fresh Spawn', 'Key Finder', 'Combo Learner', 'Combo Regular', 'Kit Master'],
    });
  });

  it('ranks the 60-second examples for both decks', () => {
    const examples: [number, 0 | 1 | 2 | 3 | 4, number | null][] = [
      [0, 0, 1], [1, 1, 4], [4, 1, 1], [5, 2, 5],
      [9, 2, 1], [10, 3, 6], [15, 3, 1], [16, 4, null], [40, 4, null],
    ];

    for (const deck of decks) {
      for (const [count, level, toNext] of examples) expectRank(deck, count, 60, level, toNext);
    }
  });

  it.each([
    [30, [1, 3, 5, 8]],
    [90, [2, 8, 15, 24]],
    [15, [1, 2, 3, 4]],
    [5, [1, 2, 3, 4]],
  ] as const)('checks threshold boundaries for a %i-second round', (seconds, thresholds) => {
    for (const deck of decks) {
      thresholds.forEach((threshold, index) => {
        const level = (index + 1) as 1 | 2 | 3 | 4;
        expectRank(deck, threshold - 1, seconds, (level - 1) as 0 | 1 | 2 | 3, 1);
        expectRank(
          deck,
          threshold,
          seconds,
          level,
          level === 4 ? null : thresholds[index + 1]! - threshold,
        );
      });
    }
  });

  it('cleans invalid and fractional from-memory counts', () => {
    for (const deck of decks) {
      expectRank(deck, Number.NaN, 60, 0, 1);
      expectRank(deck, -3, 60, 0, 1);
      expectRank(deck, 2.9, 60, 1, 3);
      expectRank(deck, Number.POSITIVE_INFINITY, 60, 0, 1);
    }
  });

  it('uses a 60-second round for invalid or too-short durations', () => {
    for (const deck of decks) {
      expectRank(deck, 5, Number.NaN, 2, 5);
      expectRank(deck, 5, 0, 2, 5);
      expectRank(deck, 5, -5, 2, 5);
    }
  });

  it('never lowers a level as the from-memory count increases', () => {
    for (const seconds of [5, 15, 30, 45, 60, 90, 120]) {
      for (const deck of decks) {
        let previousLevel = 0;
        for (let fromMemory = 0; fromMemory <= 40; fromMemory += 1) {
          const currentLevel = rankFor(deck, fromMemory, seconds).level;
          expect(currentLevel).toBeGreaterThanOrEqual(previousLevel);
          previousLevel = currentLevel;
        }
      }
    }
  });

  it('has five distinct titles per deck and a title entry for every deck', () => {
    for (const deck of decks) expect(new Set(RANK_TITLES[deck]).size).toBe(5);
    expect(Object.keys(RANK_TITLES).sort()).toEqual(Object.keys(DECKS).sort());
  });
});