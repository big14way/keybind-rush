import { describe, expect, it } from 'vitest';
import { DECKS } from '../src/decks/index.ts';
import type { DeckEntry } from '../src/engine/types.ts';
import { practiceEntries, practiceQuery } from '../src/practice.ts';

const entry = (id: string): DeckEntry => ({
  id,
  name: id,
  blurb: '',
  group: 'Test',
  tier: 1,
  effect: 'popup',
  keys: { kind: 'seq', codes: [] },
  also: [],
  reach: 'tab',
});

const sampleEntries = [entry('A'), entry('B'), entry('C'), entry('D'), entry('X.Y')];

describe('practice links', () => {
  it('encodes the deck, keymap, and the first three valid ids', () => {
    expect(practiceQuery('ide', 'mac', ['GotoDeclaration', '$Undo', 'EditorDuplicate'])).toBe(
      '?deck=ide&keymap=mac&practice=GotoDeclaration.%24Undo.EditorDuplicate',
    );
  });

  it('encodes the deck and dots inside ids', () => {
    expect(practiceQuery('my deck&', 'win', ['Refactorings.QuickListPopupAction'])).toBe(
      '?deck=my%20deck%26&keymap=win&practice=Refactorings%2EQuickListPopupAction',
    );
  });

  it('uses at most the first three ids and keeps only the first occurrence of duplicates', () => {
    expect(practiceQuery('ide', 'mac', ['A', 'B', 'A', 'C'])).toBe(
      '?deck=ide&keymap=mac&practice=A.B',
    );
    expect(practiceQuery('ide', 'mac', ['A', 'B', 'C', 'D'])).toBe(
      '?deck=ide&keymap=mac&practice=A.B.C',
    );
  });

  it('omits ids outside the allowed format and accepts the 80-character limit', () => {
    expect(practiceQuery('ide', 'mac', ['bad!', 'a'.repeat(81)])).toBe('');
    expect(practiceQuery('ide', 'mac', ['A_$.-', 'a'.repeat(80)])).toBe(
      `?deck=ide&keymap=mac&practice=A_%24%2E-.${'a'.repeat(80)}`,
    );
  });

  it('returns an empty string when no id remains', () => {
    expect(practiceQuery('ide', 'mac', [])).toBe('');
    expect(practiceQuery('ide', 'mac', ['invalid id', 'also!'])).toBe('');
  });
});

describe('practice entries', () => {
  it.each([
    ['A.B.C', ['A', 'B', 'C']],
    ['A.X.Y.B', ['A', 'X.Y', 'B']],
    ['A.nope.B', ['A', 'B']],
    ['A.A.B', ['A', 'B']],
    ['A.B.C.D', ['A', 'B', 'C']],
    ['X.A', ['A']],
  ])('reads %s in link order', (value, expected) => {
    expect(practiceEntries(value, sampleEntries).map(({ id }) => id)).toEqual(expected);
  });

  it('returns no entries for null, empty, or overlong values', () => {
    expect(practiceEntries(null, sampleEntries)).toEqual([]);
    expect(practiceEntries('', sampleEntries)).toEqual([]);
    expect(practiceEntries('A'.repeat(301), sampleEntries)).toEqual([]);
  });

  it('accepts a value of 300 characters and skips malformed parts without throwing', () => {
    const value = `${'x'.repeat(298)}.A`;
    expect(value).toHaveLength(300);
    expect(practiceEntries(value, sampleEntries).map(({ id }) => id)).toEqual(['A']);
    expect(() => practiceEntries('%ZZ.A', sampleEntries)).not.toThrow();
    expect(practiceEntries('%ZZ.A', sampleEntries).map(({ id }) => id)).toEqual(['A']);
  });

  it('joins decoded dot-separated parts to match an id containing a dot', () => {
    const query = practiceQuery('ide', 'mac', ['A', 'X.Y', 'B']);
    const value = new URLSearchParams(query).get('practice');
    expect(value).toBe('A.X.Y.B');
    expect(practiceEntries(value, sampleEntries).map(({ id }) => id)).toEqual(['A', 'X.Y', 'B']);
  });

  it('round-trips the first three entries of the real IDE deck', () => {
    const entries = DECKS.ide.entries.mac;
    const expected = entries.slice(0, 3);
    const query = practiceQuery('ide', 'mac', expected.map(({ id }) => id));
    const value = new URLSearchParams(query).get('practice');
    expect(practiceEntries(value, entries)).toEqual(expected);
  });

  const undo = DECKS.ide.entries.mac.find(({ id }) => id === '$Undo');
  if (undo) {
    it('round-trips a list containing $Undo from the real IDE deck', () => {
      const entries = DECKS.ide.entries.mac;
      const expected = [undo, ...entries.filter(({ id }) => id !== undo.id).slice(0, 2)];
      const query = practiceQuery('ide', 'mac', expected.map(({ id }) => id));
      const value = new URLSearchParams(query).get('practice');
      expect(practiceEntries(value, entries)).toEqual(expected);
    });
  }
});