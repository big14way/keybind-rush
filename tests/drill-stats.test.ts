import { describe, expect, it } from 'vitest';
import { drillLine, drillStats } from '../src/drill-stats.ts';
import type { ScoreRow } from '../src/store.ts';

const row = (overrides: Partial<ScoreRow> = {}): ScoreRow => ({
  id: 'round', name: 'Round', score: 0, hits: 0, hinted: 0, medianMs: null, bestStreak: 0, deck: 'ide', platform: 'mac', at: 0,
  ...overrides,
});

describe('drill statistics', () => {
  it('returns zeroes for no rows', () => {
    expect(drillStats([])).toEqual({ rounds: 0, drills: 0, asked: 0, before: 0, after: 0 });
  });

  it('counts rows without a drill as rounds only', () => {
    const stats = drillStats([row(), row({ drillAsked: 0 }), row({ drillAsked: Number.NaN, drillBefore: 3, drillFromMemory: 2 })]);

    expect(stats).toEqual({ rounds: 3, drills: 0, asked: 0, before: 0, after: 0 });
    expect(drillLine(stats)).toBe('No drill played yet.');
  });

  it('counts drills and their prompt counts across a mix of rows', () => {
    const stats = drillStats([
      row({ drillAsked: 3, drillBefore: 2, drillFromMemory: 1 }),
      row({ drillAsked: 2.9, drillBefore: 4, drillFromMemory: 1 }),
      row(),
    ]);

    expect(stats).toEqual({ rounds: 3, drills: 2, asked: 5, before: 4, after: 2 });
  });

  it('floors drillAsked and ignores a value below one', () => {
    const stats = drillStats([
      row({ drillAsked: 0 }),
      row({ drillAsked: Number.NaN }),
      row({ drillAsked: 2.9, drillBefore: 1.9, drillFromMemory: 2.9 }),
    ]);

    expect(stats).toEqual({ rounds: 3, drills: 1, asked: 2, before: 1, after: 2 });
  });

  it('caps before and after at the row drillAsked count', () => {
    expect(drillStats([row({ drillAsked: 2, drillBefore: 8, drillFromMemory: 5 })])).toEqual({
      rounds: 1, drills: 1, asked: 2, before: 2, after: 2,
    });
  });

  it('counts missing, non-finite, or negative before and after values as zero', () => {
    expect(drillStats([
      row({ drillAsked: 3 }),
      row({ drillAsked: 3, drillBefore: Number.NaN, drillFromMemory: Number.POSITIVE_INFINITY }),
      row({ drillAsked: 3, drillBefore: -1, drillFromMemory: -1 }),
    ])).toEqual({ rounds: 3, drills: 3, asked: 9, before: 0, after: 0 });
  });

  it('does not change the array or rows it is given', () => {
    const rows: readonly ScoreRow[] = Object.freeze([
      Object.freeze(row({ drillAsked: 2, drillBefore: 1, drillFromMemory: 1 })),
      Object.freeze(row()),
    ]);
    const original = JSON.stringify(rows);

    drillStats(rows);

    expect(JSON.stringify(rows)).toBe(original);
  });
});

describe('drill staff line', () => {
  it('uses the exact example sentence', () => {
    expect(drillLine({ rounds: 12, drills: 5, asked: 14, before: 3, after: 9 })).toBe(
      '5 of 12 rounds went on to the drill. Of the 14 prompts asked again, 3 had been answered from memory in the round and 9 were in the drill.',
    );
  });

  it('uses singular forms for one round, prompt, and drill answer', () => {
    expect(drillLine({ rounds: 1, drills: 1, asked: 1, before: 1, after: 1 })).toBe(
      '1 of 1 round went on to the drill. Of the 1 prompt asked again, 1 had been answered from memory in the round and 1 was in the drill.',
    );
  });
});