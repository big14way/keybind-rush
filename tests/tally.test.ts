import { describe, expect, it, vi } from 'vitest';
import { addRound, dropDay, hardest, loadTallies, saveTallies, tallyCsv, type DeckTally, type Tallies } from '../src/tally.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const KEY = 'keybind-rush.tally.v1';

describe('prompt tallies', () => {
  it('counts outcomes without changing frozen input at any level', () => {
    const tallies: Tallies = {
      '2026-12-24': {
        ide: {
          existing: { asked: 2, fromMemory: 1, hinted: 1, skipped: 0 },
        },
        arena: {
          other: { asked: 1, fromMemory: 0, hinted: 0, skipped: 1 },
        },
      },
      '2026-12-23': {
        ide: {
          old: { asked: 3, fromMemory: 2, hinted: 1, skipped: 0 },
        },
      },
    };
    const before = JSON.stringify(tallies);
    for (const day of Object.values(tallies)) {
      for (const deck of Object.values(day)) {
        for (const prompt of Object.values(deck)) Object.freeze(prompt);
        Object.freeze(deck);
      }
      Object.freeze(day);
    }
    Object.freeze(tallies);

    const updated = addRound(tallies, '2026-12-24', 'ide', [
      { id: 'existing', outcome: 'hit' },
      { id: 'new', outcome: 'hinted' },
      { id: 'existing', outcome: 'skipped' },
    ]);

    expect(updated).toEqual({
      '2026-12-24': {
        ide: {
          existing: { asked: 4, fromMemory: 2, hinted: 1, skipped: 1 },
          new: { asked: 1, fromMemory: 0, hinted: 1, skipped: 0 },
        },
        arena: { other: { asked: 1, fromMemory: 0, hinted: 0, skipped: 1 } },
      },
      '2026-12-23': { ide: { old: { asked: 3, fromMemory: 2, hinted: 1, skipped: 0 } } },
    });
    expect(updated).not.toBe(tallies);
    expect(JSON.stringify(tallies)).toBe(before);
  });

  it('adds rounds for the same day and deck and keeps other days and decks separate', () => {
    const first = addRound({}, '2026-12-24', 'ide', [{ id: 'a', outcome: 'hit' }]);
    const second = addRound(first, '2026-12-24', 'ide', [{ id: 'a', outcome: 'hinted' }]);
    const third = addRound(second, '2026-12-24', 'arena', [{ id: 'a', outcome: 'skipped' }]);
    const fourth = addRound(third, '2026-12-25', 'ide', [{ id: 'a', outcome: 'hit' }]);

    expect(fourth).toEqual({
      '2026-12-24': {
        ide: { a: { asked: 2, fromMemory: 1, hinted: 1, skipped: 0 } },
        arena: { a: { asked: 1, fromMemory: 0, hinted: 0, skipped: 1 } },
      },
      '2026-12-25': { ide: { a: { asked: 1, fromMemory: 1, hinted: 0, skipped: 0 } } },
    });
  });

  it('returns the original tallies for an empty round without adding a day or deck', () => {
    const tallies: Tallies = { '2026-12-24': { ide: {} } };
    expect(addRound(tallies, '2026-12-25', 'arena', [])).toBe(tallies);
    expect(tallies).toEqual({ '2026-12-24': { ide: {} } });
    expect(addRound({}, '2026-12-24', 'ide', [])).toEqual({});
  });

  it('drops invalid nested storage data, cleans counts, and removes empty prompts, decks, and days', () => {
    const stored = {
      '2026-12-24': {
        ide: {
          good: { asked: 3.9, fromMemory: 1.8, hinted: 2.9, skipped: 0 },
          negative: { asked: 2, fromMemory: -1, hinted: 0, skipped: 0 },
          zero: { asked: 0, fromMemory: 9, hinted: 0, skipped: 0 },
          missingAsked: { fromMemory: 2 },
          nullPrompt: null,
          arrayPrompt: [],
          numberPrompt: 42,
        },
        nullDeck: null,
        arrayDeck: [],
        numberDeck: 9,
        emptyDeck: { zero: { asked: 0 } },
      },
      nullDay: null,
      arrayDay: [],
      numberDay: 4,
      emptyDay: { emptyDeck: { zero: { asked: 0 } } },
    };
    const storage = memoryStorage({ [KEY]: JSON.stringify(stored) });

    expect(loadTallies(storage)).toEqual({
      '2026-12-24': {
        ide: {
          good: { asked: 3, fromMemory: 1, hinted: 2, skipped: 0 },
          negative: { asked: 2, fromMemory: 0, hinted: 0, skipped: 0 },
        },
      },
    });
  });

  it('returns empty tallies for missing, malformed, or non-object root data', () => {
    expect(loadTallies(memoryStorage())).toEqual({});
    expect(loadTallies(memoryStorage({ [KEY]: '{not json' }))).toEqual({});
    expect(loadTallies(memoryStorage({ [KEY]: '[]' }))).toEqual({});
    expect(loadTallies(memoryStorage({ [KEY]: 'null' }))).toEqual({});
    expect(loadTallies(memoryStorage({ [KEY]: '4' }))).toEqual({});
  });

  it('treats a non-finite NaN count as zero', () => {
    const parse = vi.spyOn(JSON, 'parse').mockReturnValue({
      day: { deck: { nan: { asked: Number.NaN }, valid: { asked: 2, fromMemory: Number.NaN } } },
    });
    try {
      expect(loadTallies(memoryStorage({ [KEY]: '{}' }))).toEqual({
        day: { deck: { valid: { asked: 2, fromMemory: 0, hinted: 0, skipped: 0 } } },
      });
    } finally {
      parse.mockRestore();
    }
  });

  it('saves and reloads tallies, and returns them when storage refuses a write', () => {
    const tallies: Tallies = {
      '2026-12-24': { ide: { a: { asked: 4, fromMemory: 2, hinted: 1, skipped: 1 } } },
    };
    const storage = memoryStorage();
    expect(saveTallies(tallies, storage)).toBe(tallies);
    expect(loadTallies(storage)).toEqual(tallies);

    const blocked = { setItem: () => { throw new Error('quota'); } };
    expect(saveTallies(tallies, blocked)).toBe(tallies);
  });

  it('drops one day without mutating input and preserves identity when it is absent', () => {
    const tallies: Tallies = {
      first: { ide: { a: { asked: 1, fromMemory: 1, hinted: 0, skipped: 0 } } },
      second: { arena: { b: { asked: 2, fromMemory: 0, hinted: 1, skipped: 1 } } },
    };
    const before = JSON.stringify(tallies);

    expect(dropDay(tallies, 'first')).toEqual({ second: tallies.second });
    expect(JSON.stringify(tallies)).toBe(before);
    expect(dropDay(tallies, 'missing')).toBe(tallies);
  });

  it('orders hardest prompts by memory share, asked count, and plain id order', () => {
    const deck: DeckTally = {
      known: { asked: 4, fromMemory: 2, hinted: 2, skipped: 0 },
      charlie: { asked: 4, fromMemory: 1, hinted: 3, skipped: 0 },
      bravo: { asked: 4, fromMemory: 1, hinted: 2, skipped: 1 },
      alpha: { asked: 8, fromMemory: 2, hinted: 4, skipped: 2 },
      neverFromMemory: { asked: 3, fromMemory: 0, hinted: 2, skipped: 1 },
    };

    expect(hardest(deck).map(({ id }) => id)).toEqual(['neverFromMemory', 'alpha', 'bravo', 'charlie', 'known']);
    expect(hardest(undefined)).toEqual([]);
    expect(hardest({})).toEqual([]);
  });

  it('applies minAsked and limit to hardest prompts', () => {
    const deck: DeckTally = {
      often: { asked: 6, fromMemory: 1, hinted: 3, skipped: 2 },
      enough: { asked: 3, fromMemory: 1, hinted: 2, skipped: 0 },
      tooFew: { asked: 2, fromMemory: 0, hinted: 2, skipped: 0 },
    };

    expect(hardest(deck, 3, 1).map(({ id }) => id)).toEqual(['often']);
    expect(hardest(deck, 4, 5).map(({ id }) => id)).toEqual(['often']);
    expect(hardest(deck, 0, 0)).toEqual([]);
  });

  it('exports sorted CSV with CRLF, escaped fields, and formula-safe names', () => {
    const tallies: Tallies = {
      '2026-12-25': { z: { last: { asked: 1, fromMemory: 0, hinted: 0, skipped: 1 } } },
      '2026-12-24': {
        'a,deck': {
          'id"line\n': { asked: 4, fromMemory: 2, hinted: 1, skipped: 1 },
          alpha: { asked: 1, fromMemory: 1, hinted: 0, skipped: 0 },
        },
        a: {
          at: { asked: 2, fromMemory: 0, hinted: 1, skipped: 1 },
          plus: { asked: 2, fromMemory: 1, hinted: 1, skipped: 0 },
          minus: { asked: 2, fromMemory: 1, hinted: 1, skipped: 0 },
        },
      },
    };
    const names: Record<string, string> = {
      'a,deck/id"line\n': '=Ada,"A"\r\n',
      'a,deck/alpha': '+Plus',
      'a/at': '@At',
      'a/minus': '-Minus',
      'a/plus': 'Plain',
      'z/last': 'Last',
    };

    expect(tallyCsv(tallies, (deck, id) => names[`${deck}/${id}`] ?? id)).toBe(
      'day,deck,id,name,asked,from_memory,hinted,skipped\r\n' +
      '2026-12-24,a,at,\'@At,2,0,1,1\r\n' +
      '2026-12-24,a,minus,\'-Minus,2,1,1,0\r\n' +
      '2026-12-24,a,plus,Plain,2,1,1,0\r\n' +
      '2026-12-24,"a,deck",alpha,\'+Plus,1,1,0,0\r\n' +
      '2026-12-24,"a,deck","id""line\n","\'=Ada,""A""\r\n",4,2,1,1\r\n' +
      '2026-12-25,z,last,Last,1,0,0,1\r\n',
    );
    expect(tallyCsv({}, () => 'unused')).toBe('day,deck,id,name,asked,from_memory,hinted,skipped\r\n');
  });
});