import { describe, expect, it } from 'vitest';
import { isSimple, simpleOnly, warmUpFirst } from '../src/engine/simple.ts';
import type { Binding, Chord, DeckEntry, Sequence } from '../src/engine/types.ts';

const chord = (modifiers: number): Chord => ({
  kind: 'chord',
  code: 'KeyA',
  meta: modifiers > 0,
  ctrl: modifiers > 1,
  alt: modifiers > 2,
  shift: modifiers > 3,
});

const sequence = (length: number): Sequence => ({
  kind: 'seq',
  codes: Array.from({ length }, (_, index) => `Key${String.fromCharCode(65 + index)}`),
});

const item = (id: string, keys: Binding, also: Binding[] = []): Pick<DeckEntry, 'id' | 'keys' | 'also'> => ({ id, keys, also });

describe('simple bindings', () => {
  it('accepts chords with at most one modifier', () => {
    expect(isSimple(chord(0))).toBe(true);
    expect(isSimple(chord(1))).toBe(true);
    expect(isSimple(chord(2))).toBe(false);
    expect(isSimple(chord(3))).toBe(false);
  });

  it('accepts double taps and sequences of up to two codes', () => {
    expect(isSimple({ kind: 'double', key: 'Shift' })).toBe(true);
    expect(isSimple(sequence(1))).toBe(true);
    expect(isSimple(sequence(2))).toBe(true);
    expect(isSimple(sequence(3))).toBe(false);
  });

  it('filters by keys only and keeps the original order', () => {
    const entries = [
      item('complex-with-simple-alternative', chord(2), [chord(0)]),
      item('simple', chord(1)),
      item('sequence', sequence(2)),
      item('complex', sequence(3)),
    ];

    expect(simpleOnly(entries).map(({ id }) => id)).toEqual(['simple', 'sequence']);
  });
});

describe('warmUpFirst', () => {
  const entries = [
    item('complex-1', chord(2)),
    item('simple-1', chord(0)),
    item('complex-2', sequence(3)),
    item('simple-2', sequence(2)),
    item('simple-3', { kind: 'double', key: 'Control' }),
    item('complex-3', chord(3)),
  ];

  it('puts the first requested simple entries first and keeps every other entry ordered', () => {
    expect(warmUpFirst(entries, 2).map(({ id }) => id)).toEqual([
      'simple-1', 'simple-2', 'complex-1', 'complex-2', 'simple-3', 'complex-3',
    ]);
  });

  it('leads with all available simple entries when there are too few or none', () => {
    expect(warmUpFirst(entries, 9).slice(0, 3).map(({ id }) => id)).toEqual(['simple-1', 'simple-2', 'simple-3']);
    const complex = entries.filter(({ keys }) => !isSimple(keys));
    expect(warmUpFirst(complex, 3)).toEqual(complex);
  });

  it('leaves the order unchanged for non-positive or non-finite counts', () => {
    for (const count of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(warmUpFirst(entries, count)).toEqual(entries);
    }
  });

  it('rounds a fractional count down and respects simple entries already at the start', () => {
    expect(warmUpFirst(entries, 2.7).map(({ id }) => id).slice(0, 2)).toEqual(['simple-1', 'simple-2']);
    const alreadySimple = [entries[1]!, entries[3]!, entries[0]!];
    expect(warmUpFirst(alreadySimple, 2)).toEqual(alreadySimple);
  });

  it('does not mutate the input or lose or repeat an entry', () => {
    const original = [...entries];
    const result = warmUpFirst(entries, 2);

    expect(entries).toEqual(original);
    expect(result).not.toBe(entries);
    expect(result).toHaveLength(entries.length);
    expect(result.map(({ id }) => id).sort()).toEqual(entries.map(({ id }) => id).sort());
  });
});