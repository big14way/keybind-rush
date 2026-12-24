import { type KeyLayout, US_LAYOUT } from '../engine/layout.ts';
import type { Platform } from '../engine/types.ts';
import { el } from './dom.ts';

type Key = [code: string, label: string, width?: number];

const FUNCTION_ROW: Key[] = [
  ['Escape', 'esc', 1.5],
  ...Array.from({ length: 12 }, (_, i): Key => [`F${i + 1}`, `F${i + 1}`]),
];

const letters = (codes: string): Key[] => [...codes].map((c): Key => [`Key${c}`, c]);

const ROWS: Key[][] = [
  [
    ['Backquote', '`'],
    ...[...'1234567890'].map((d): Key => [`Digit${d}`, d]),
    ['Minus', '-'],
    ['Equal', '='],
    ['Backspace', '⌫', 2],
  ],
  [['Tab', 'tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'caps', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', ';'], ['Quote', "'"], ['Enter', '⏎', 2.25]],
  [['ShiftLeft', 'shift', 2.25], ...letters('ZXCVBNM'), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'shift', 2.75]],
];

const BOTTOM: Record<Platform, Key[]> = {
  mac: [
    ['Fn', 'fn'],
    ['ControlLeft', '⌃', 1.25],
    ['AltLeft', '⌥', 1.25],
    ['MetaLeft', '⌘', 1.5],
    ['Space', '', 5],
    ['MetaRight', '⌘', 1.5],
    ['AltRight', '⌥', 1.25],
    ['ArrowLeft', '←'],
    ['ArrowUp', '↑'],
    ['ArrowDown', '↓'],
    ['ArrowRight', '→'],
  ],
  win: [
    ['ControlLeft', 'ctrl', 1.5],
    ['MetaLeft', 'win', 1.25],
    ['AltLeft', 'alt', 1.25],
    ['Space', '', 5.25],
    ['AltRight', 'alt', 1.25],
    ['ControlRight', 'ctrl', 1.5],
    ['ArrowLeft', '←'],
    ['ArrowUp', '↑'],
    ['ArrowDown', '↓'],
    ['ArrowRight', '→'],
  ],
};

const HELD = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'Fn']);

export interface OnScreenKeyboard {
  element: HTMLElement;
  /** Light up the keys of the answer. An empty list clears the hint. */
  hint(codes: string[]): void;
  /** Show a physical key as held down or released. */
  press(code: string, down: boolean): void;
  releaseAll(): void;
  /** Print on each letter and punctuation key what it types on this keyboard; blank where that is not known. */
  relabel(layout: KeyLayout): void;
}

export function createKeyboard(platform: Platform): OnScreenKeyboard {
  const keys = new Map<string, HTMLElement>();
  const row = (definition: Key[]) =>
    el(
      'div',
      { class: 'kb-row' },
      ...definition.map(([code, label, width = 1]) => {
        const key = el('span', { class: 'kb-key', style: `--w:${width}` }, label);
        keys.set(code, key);
        return key;
      }),
    );
  const element = el(
    'div',
    { class: 'kb', 'aria-hidden': 'true' },
    row(FUNCTION_ROW),
    ...ROWS.map(row),
    row(BOTTOM[platform]),
  );

  return {
    element,
    hint(codes) {
      for (const key of keys.values()) key.classList.remove('is-hint');
      for (const code of codes) keys.get(code)?.classList.add('is-hint');
    },
    press(code, down) {
      const key = keys.get(code);
      if (!key) return;
      key.classList.toggle('is-down', down);
      // macOS sends no keyup for a key released while Command is held, so a pressed key
      // that is not a modifier lets go by itself.
      if (down && !HELD.has(code)) window.setTimeout(() => key.classList.remove('is-down'), 260);
    },
    releaseAll() {
      for (const key of keys.values()) key.classList.remove('is-down');
    },
    relabel(layout) {
      for (const code of US_LAYOUT.keys()) {
        const key = keys.get(code);
        if (key) key.textContent = (layout.get(code) ?? '').toUpperCase();
      }
    },
  };
}
