import { describe, expect, it } from 'vitest';
import { DECKS } from '../src/decks/index.ts';
import { entryName } from '../src/decks/names.ts';

describe('entryName', () => {
  it('finds every prompt of both decks on both keymaps', () => {
    for (const deck of ['ide', 'arena'] as const) {
      for (const platform of ['mac', 'win'] as const) {
        for (const entry of DECKS[deck].entries[platform]) expect(entryName(deck, entry.id)).toBe(entry.name);
      }
    }
  });

  it('gives the id back for a prompt or a deck it does not know', () => {
    expect(entryName('ide', 'NoSuchAction')).toBe('NoSuchAction');
    expect(entryName('chess', 'e4')).toBe('e4');
  });
});
