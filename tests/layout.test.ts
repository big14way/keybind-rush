import { describe, expect, it } from 'vitest';
import {
  AZERTY_LAYOUT,
  certain,
  cleanEvidence,
  fromLayoutMap,
  layoutName,
  learn,
  logicalCode,
  physicalCode,
  QWERTZ_LAYOUT,
  resolveLayout,
  typable,
  US_LAYOUT,
  type KeyLayout,
} from '../src/engine/layout.ts';
import type { Binding, Chord, Sequence } from '../src/engine/types.ts';

const chord = (code: string): Chord => ({
  kind: 'chord', code, meta: true, ctrl: false, alt: false, shift: false,
});

describe('layout tables', () => {
  it('contains the expected keys and layout-specific mappings', () => {
    expect(US_LAYOUT.size).toBe(37);
    expect(QWERTZ_LAYOUT.size).toBe(26);
    expect(AZERTY_LAYOUT.size).toBe(26);
    expect(US_LAYOUT.get('KeyY')).toBe('y');
    expect(QWERTZ_LAYOUT.get('KeyY')).toBe('z');
    expect(QWERTZ_LAYOUT.get('KeyZ')).toBe('y');
    expect(AZERTY_LAYOUT.get('KeyQ')).toBe('a');
    expect(AZERTY_LAYOUT.get('KeyA')).toBe('q');
    expect(AZERTY_LAYOUT.get('KeyW')).toBe('z');
    expect(AZERTY_LAYOUT.get('KeyZ')).toBe('w');
    expect(AZERTY_LAYOUT.get('Semicolon')).toBe('m');
    expect(AZERTY_LAYOUT.has('KeyM')).toBe(false);
    expect(AZERTY_LAYOUT.has('Slash')).toBe(false);
  });
});

describe('certain', () => {
  it.each([
    ['empty evidence', new Map(), false],
    ['KeyE typing e', new Map([['KeyE', 'e']]), false],
    ['KeyY typing y', new Map([['KeyY', 'y']]), false],
    ['KeyZ typing z', new Map([['KeyZ', 'z']]), true],
    ['KeyY typing z', new Map([['KeyY', 'z']]), true],
    ['KeyQ typing a', new Map([['KeyQ', 'a']]), true],
    ['KeyY typing y and KeyA typing a', new Map([['KeyY', 'y'], ['KeyA', 'a']]), true],
    ['Dvorak-like KeyS typing o', new Map([['KeyS', 'o']]), true],
  ])('checks %s', (_label, evidence, expected) => {
    expect(certain(evidence)).toBe(expected);
  });
});

describe('learn', () => {
  it('learns an unmodified letter and returns a new map', () => {
    const evidence: KeyLayout = new Map();
    const result = learn(evidence, { code: 'KeyY', key: 'Z', alt: false });
    expect(result).not.toBe(evidence);
    expect(result.get('KeyY')).toBe('z');
    expect(evidence.size).toBe(0);
  });

  it('can learn a letter from a punctuation code', () => {
    expect(learn(new Map(), { code: 'Slash', key: 'A', alt: false }).get('Slash')).toBe('a');
  });

  it.each([
    ['Alt held', 'KeyA', 'a', true],
    ['digit code', 'Digit1', 'a', false],
    ['symbol key', 'KeyA', '!', false],
    ['multi-character key', 'KeyA', 'Dead', false],
    ['code outside both sets', 'Enter', 'a', false],
  ])('ignores a %s', (_label, code, key, alt) => {
    const evidence: KeyLayout = new Map();
    expect(learn(evidence, { code, key, alt })).toBe(evidence);
  });

  it('accepts uppercase letters, preserves identity for known evidence, and moves a letter', () => {
    const empty: KeyLayout = new Map();
    const first = learn(empty, { code: 'KeyA', key: 'A', alt: false });
    expect(first.get('KeyA')).toBe('a');
    expect(learn(first, { code: 'KeyA', key: 'a', alt: false })).toBe(first);

    const moved = learn(first, { code: 'KeyB', key: 'a', alt: false });
    expect(moved.get('KeyA')).toBeUndefined();
    expect(moved.get('KeyB')).toBe('a');
    expect(first.get('KeyA')).toBe('a');
  });
});

describe('resolveLayout', () => {
  it('selects US for empty or shared evidence', () => {
    expect(resolveLayout(new Map())).toBe(US_LAYOUT);
    expect(resolveLayout(new Map([['KeyD', 'd'], ['KeyE', 'e']]))).toBe(US_LAYOUT);
  });

  it('returns the exact matching QWERTZ or AZERTY table', () => {
    expect(resolveLayout(new Map([['KeyY', 'z']]))).toBe(QWERTZ_LAYOUT);
    expect(resolveLayout(new Map([['KeyQ', 'a']]))).toBe(AZERTY_LAYOUT);
    expect(resolveLayout(new Map([['Semicolon', 'm']]))).toBe(AZERTY_LAYOUT);
  });

  it('overlays conflicting evidence and removes the old location of its letter', () => {
    const resolved = resolveLayout(new Map([['KeyS', 'o']]));
    expect(resolved).not.toBe(US_LAYOUT);
    expect(resolved.get('KeyS')).toBe('o');
    expect(resolved.has('KeyO')).toBe(false);
    expect(resolved.get('KeyA')).toBe('a');
  });
});

describe('fromLayoutMap', () => {
  it('keeps supported single-character entries and lower-cases their values', () => {
    const result = fromLayoutMap([
      ['KeyA', 'A'], ['BracketLeft', 'Ü'], ['Digit1', '1'], ['KeyB', 'Dead'], ['Mystery', 'x'],
    ]);
    expect(Array.from(result)).toEqual([['KeyA', 'a'], ['BracketLeft', 'ü']]);
  });
});

describe('code translation', () => {
  it('converts only known letters from physical to logical codes', () => {
    expect(logicalCode('KeyA', US_LAYOUT)).toBe('KeyA');
    expect(logicalCode('KeyY', QWERTZ_LAYOUT)).toBe('KeyZ');
    expect(logicalCode('Semicolon', AZERTY_LAYOUT)).toBe('KeyM');
    expect(logicalCode('KeyM', AZERTY_LAYOUT)).toBe('KeyM');
    expect(logicalCode('Digit1', AZERTY_LAYOUT)).toBe('Digit1');
    expect(logicalCode('Enter', QWERTZ_LAYOUT)).toBe('Enter');
    expect(logicalCode('F6', US_LAYOUT)).toBe('F6');
    expect(logicalCode('Slash', US_LAYOUT)).toBe('Slash');
  });

  it('converts logical letters to their physical key and round-trips layout entries', () => {
    expect(physicalCode('KeyA', US_LAYOUT)).toBe('KeyA');
    expect(physicalCode('KeyA', new Map())).toBe('KeyA');
    expect(physicalCode('KeyZ', QWERTZ_LAYOUT)).toBe('KeyY');
    expect(physicalCode('KeyM', AZERTY_LAYOUT)).toBe('Semicolon');
    expect(physicalCode('Digit1', AZERTY_LAYOUT)).toBe('Digit1');
    expect(physicalCode('Enter', QWERTZ_LAYOUT)).toBe('Enter');
    expect(physicalCode('F6', US_LAYOUT)).toBe('F6');
    expect(physicalCode('Slash', US_LAYOUT)).toBe('Slash');

    for (const code of QWERTZ_LAYOUT.keys()) {
      expect(physicalCode(logicalCode(code, QWERTZ_LAYOUT), QWERTZ_LAYOUT)).toBe(code);
    }
    for (const code of AZERTY_LAYOUT.keys()) {
      expect(physicalCode(logicalCode(code, AZERTY_LAYOUT), AZERTY_LAYOUT)).toBe(code);
    }
  });
});

describe('typable', () => {
  const sequence: Sequence = { kind: 'seq', codes: ['KeyA', 'Slash'] };
  const doubleTap: Binding = { kind: 'double', key: 'Shift' };

  it.each([
    ['US', US_LAYOUT, true],
    ['QWERTZ', QWERTZ_LAYOUT, false],
    ['AZERTY', AZERTY_LAYOUT, false],
  ] as const)('checks chords, sequences, and double taps on %s', (_name, layout, slashTypable) => {
    expect(typable(chord('KeyZ'), layout)).toBe(true);
    expect(typable(chord('Slash'), layout)).toBe(slashTypable);
    expect(typable(sequence, layout)).toBe(slashTypable);
    expect(typable(doubleTap, layout)).toBe(true);
    expect(typable(chord('Digit1'), layout)).toBe(true);
    expect(typable(chord('Enter'), layout)).toBe(true);
    expect(typable(chord('F6'), layout)).toBe(true);
  });
});

describe('layoutName', () => {
  it('recognizes the three built-in tables using letter entries', () => {
    expect(layoutName(US_LAYOUT)).toBe('US');
    expect(layoutName(QWERTZ_LAYOUT)).toBe('QWERTZ');
    expect(layoutName(AZERTY_LAYOUT)).toBe('AZERTY');
  });

  it('recognizes a full German map despite its punctuation mapping', () => {
    const german = fromLayoutMap([
      ...QWERTZ_LAYOUT,
      ['BracketLeft', 'ü'],
    ]);
    expect(layoutName(german)).toBe('QWERTZ');
  });

  it('calls a Dvorak-like mapping other', () => {
    const dvorak = learn(new Map(), { code: 'KeyS', key: 'o', alt: false });
    expect(layoutName(dvorak)).toBe('other');
  });
});

describe('cleanEvidence', () => {
  it('reads object entries in order and ignores non-string or invalid entries', () => {
    const result = cleanEvidence({ KeyA: 'A', KeyB: 'b', Digit1: 'x', KeyC: 3, KeyD: 'Dead' });
    expect(Array.from(result)).toEqual([['KeyA', 'a'], ['KeyB', 'b']]);
  });

  it.each([null, ['a'], 'KeyA'])('returns empty evidence for non-plain input %j', (input) => {
    expect(cleanEvidence(input).size).toBe(0);
  });

  it('lets the later object entry move an already learned letter', () => {
    const result = cleanEvidence({ KeyA: 'x', KeyB: 'X' });
    expect(result.has('KeyA')).toBe(false);
    expect(result.get('KeyB')).toBe('x');
  });
});