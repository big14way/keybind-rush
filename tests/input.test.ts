import { describe, expect, it } from 'vitest';
import {
  attemptMatches,
  InputReader,
  isModifierCode,
  type KeyPress,
  sameBinding,
  sequenceStepMatches,
} from '../src/engine/input.ts';
import type { Chord, Sequence } from '../src/engine/types.ts';

const press = (code: string, mods = '', extra: Partial<KeyPress> = {}): KeyPress => ({
  code,
  key: code.replace(/^Key|^Digit/, '').toLowerCase(),
  meta: mods.includes('meta'),
  ctrl: mods.includes('ctrl'),
  alt: mods.includes('alt'),
  shift: mods.includes('shift'),
  repeat: false,
  ...extra,
});
const chord = (code: string, mods = ''): Chord => ({
  kind: 'chord', code,
  meta: mods.includes('meta'), ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'),
});

describe('InputReader', () => {
  it('reports a key with its modifiers as one attempt', () => {
    const reader = new InputReader();
    expect(reader.feed(press('MetaLeft', 'meta'), 0)).toBeNull();
    expect(reader.feed(press('ShiftLeft', 'meta shift'), 10)).toBeNull();
    expect(reader.feed(press('KeyA', 'meta shift'), 20)).toEqual(chord('KeyA', 'meta shift'));
  });

  it('ignores auto-repeat', () => {
    const reader = new InputReader();
    expect(reader.feed(press('KeyD', 'meta', { repeat: true }), 0)).toBeNull();
  });

  it('sees Shift tapped twice quickly as a double tap', () => {
    const reader = new InputReader(450);
    expect(reader.feed(press('ShiftLeft', 'shift'), 100)).toBeNull();
    expect(reader.feed(press('ShiftLeft', 'shift'), 400)).toEqual({ kind: 'double', key: 'Shift' });
  });

  it('accepts left then right Shift, and needs a fresh pair for the next double tap', () => {
    const reader = new InputReader(450);
    reader.feed(press('ShiftLeft', 'shift'), 0);
    expect(reader.feed(press('ShiftRight', 'shift'), 200)).toEqual({ kind: 'double', key: 'Shift' });
    expect(reader.feed(press('ShiftLeft', 'shift'), 300)).toBeNull();
  });

  it('does not count two slow taps, or taps with another key in between', () => {
    const reader = new InputReader(450);
    reader.feed(press('ShiftLeft', 'shift'), 0);
    expect(reader.feed(press('ShiftLeft', 'shift'), 600)).toBeNull();

    const second = new InputReader(450);
    second.feed(press('ShiftLeft', 'shift'), 0);
    second.feed(press('F6', 'shift'), 100);
    expect(second.feed(press('ShiftLeft', 'shift'), 200)).toBeNull();
  });

  it('does not count Shift pressed while another modifier is held', () => {
    const reader = new InputReader(450);
    reader.feed(press('ShiftLeft', 'meta shift'), 0);
    expect(reader.feed(press('ShiftLeft', 'meta shift'), 100)).toBeNull();
  });

  it('knows which codes are modifiers', () => {
    expect(isModifierCode('MetaRight')).toBe(true);
    expect(isModifierCode('AltLeft')).toBe(true);
    expect(isModifierCode('KeyA')).toBe(false);
    expect(isModifierCode('F6')).toBe(false);
  });
});

describe('matching', () => {
  it('needs the exact modifiers', () => {
    expect(sameBinding(chord('KeyL', 'meta alt'), chord('KeyL', 'meta alt'))).toBe(true);
    expect(sameBinding(chord('KeyL', 'meta'), chord('KeyL', 'meta alt'))).toBe(false);
    expect(sameBinding(chord('KeyL', 'meta alt shift'), chord('KeyL', 'meta alt'))).toBe(false);
    expect(sameBinding(chord('KeyK', 'meta alt'), chord('KeyL', 'meta alt'))).toBe(false);
  });

  it('never confuses a double tap with a chord', () => {
    expect(sameBinding({ kind: 'double', key: 'Shift' }, { kind: 'double', key: 'Shift' })).toBe(true);
    expect(sameBinding({ kind: 'double', key: 'Shift' }, { kind: 'double', key: 'Control' })).toBe(false);
    expect(sameBinding({ kind: 'double', key: 'Shift' }, chord('ShiftLeft', 'shift'))).toBe(false);
  });

  it('compares sequence codes in order and never matches them as a single attempt', () => {
    const sequence: Sequence = { kind: 'seq', codes: ['KeyQ', 'KeyE'] };
    expect(sameBinding(sequence, { kind: 'seq', codes: ['KeyQ', 'KeyE'] })).toBe(true);
    expect(sameBinding(sequence, { kind: 'seq', codes: ['KeyE', 'KeyQ'] })).toBe(false);
    expect(sameBinding(sequence, { kind: 'seq', codes: ['KeyQ', 'KeyE', 'KeyR'] })).toBe(false);
    expect(attemptMatches(chord('KeyQ'), { keys: sequence, also: [chord('KeyQ')] })).toBe(false);
  });

  it('matches a sequence step only for the exact unmodified key', () => {
    const sequence: Sequence = { kind: 'seq', codes: ['KeyQ', 'KeyE'] };
    expect(sequenceStepMatches(chord('KeyQ'), sequence, 0)).toBe(true);
    expect(sequenceStepMatches(chord('KeyE'), sequence, 0)).toBe(false);
    expect(sequenceStepMatches(chord('KeyQ', 'shift'), sequence, 0)).toBe(false);
    expect(sequenceStepMatches(chord('KeyQ', 'meta'), sequence, 0)).toBe(false);
    expect(sequenceStepMatches(chord('KeyQ', 'ctrl'), sequence, 0)).toBe(false);
    expect(sequenceStepMatches(chord('KeyQ', 'alt'), sequence, 0)).toBe(false);
    expect(sequenceStepMatches({ kind: 'double', key: 'Shift' }, sequence, 0)).toBe(false);
    expect(sequenceStepMatches(chord('KeyQ'), sequence, 2)).toBe(false);
  });

  it('accepts an alternative binding', () => {
    const entry = { keys: chord('BracketLeft', 'meta'), also: [chord('ArrowLeft', 'meta alt')] };
    expect(attemptMatches(chord('ArrowLeft', 'meta alt'), entry)).toBe(true);
    expect(attemptMatches(chord('ArrowRight', 'meta alt'), entry)).toBe(false);
  });
});
