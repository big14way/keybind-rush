import type { Binding, Chord, DoubleTap, Sequence } from './types.ts';

/** The parts of a keydown event the game looks at. */
export interface KeyPress {
  code: string;
  key: string;
  meta: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  repeat: boolean;
}

/** What the player just did: pressed a key with modifiers, or tapped a modifier twice. */
export type Attempt = Chord | DoubleTap;

const SHIFT = new Set(['ShiftLeft', 'ShiftRight']);
const CONTROL = new Set(['ControlLeft', 'ControlRight']);
const OTHER_MODIFIERS = new Set([
  'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'CapsLock', 'Fn', 'FnLock',
  'NumLock', 'ScrollLock',
]);

export function isModifierCode(code: string): boolean {
  return SHIFT.has(code) || CONTROL.has(code) || OTHER_MODIFIERS.has(code);
}

/**
 * Turns raw key presses into attempts. Holding a modifier is not an attempt; pressing a
 * non-modifier key is; so is tapping Shift (or Control) twice within `doubleTapMs`.
 */
export class InputReader {
  private lastTap: { key: 'Shift' | 'Control'; time: number } | null = null;
  private readonly doubleTapMs: number;

  constructor(doubleTapMs = 450) {
    this.doubleTapMs = doubleTapMs;
  }

  reset(): void {
    this.lastTap = null;
  }

  feed(press: KeyPress, time: number): Attempt | null {
    if (press.repeat) return null;

    if (isModifierCode(press.code)) {
      const key = SHIFT.has(press.code) ? 'Shift' : CONTROL.has(press.code) ? 'Control' : null;
      const alone =
        key === 'Shift'
          ? !press.meta && !press.ctrl && !press.alt
          : key === 'Control'
            ? !press.meta && !press.shift && !press.alt
            : false;
      if (!key || !alone) {
        this.lastTap = null;
        return null;
      }
      const previous = this.lastTap;
      if (previous && previous.key === key && time - previous.time <= this.doubleTapMs) {
        this.lastTap = null;
        return { kind: 'double', key };
      }
      this.lastTap = { key, time };
      return null;
    }

    this.lastTap = null;
    return {
      kind: 'chord',
      code: press.code,
      meta: press.meta,
      ctrl: press.ctrl,
      alt: press.alt,
      shift: press.shift,
    };
  }
}

export function sameBinding(a: Binding, b: Binding): boolean {
  if (a.kind === 'seq' || b.kind === 'seq') {
    return (
      a.kind === 'seq' &&
      b.kind === 'seq' &&
      a.codes.length === b.codes.length &&
      a.codes.every((code, index) => code === b.codes[index])
    );
  }
  if (a.kind === 'double' || b.kind === 'double') {
    return a.kind === 'double' && b.kind === 'double' && a.key === b.key;
  }
  return (
    a.code === b.code && a.meta === b.meta && a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift
  );
}

export function sequenceStepMatches(attempt: Attempt, sequence: Sequence, step: number): boolean {
  return (
    attempt.kind === 'chord' &&
    !attempt.meta &&
    !attempt.ctrl &&
    !attempt.alt &&
    !attempt.shift &&
    attempt.code === sequence.codes[step]
  );
}

/** True if the attempt is the entry's main binding or one of its alternatives. */
export function attemptMatches(attempt: Attempt, entry: { keys: Binding; also: Binding[] }): boolean {
  if (entry.keys.kind === 'seq') return false;
  return sameBinding(attempt, entry.keys) || entry.also.some((binding) => sameBinding(attempt, binding));
}
