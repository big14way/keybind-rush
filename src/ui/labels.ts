import type { Binding, Platform } from '../engine/types.ts';

/** One keycap as shown to the player. `code` ties it to a key on the on-screen keyboard. */
export interface Keycap {
  label: string;
  /** Spoken or small-print name, where the label is a symbol. */
  name?: string;
  code: string;
}

const KEY_LABELS: Record<string, string> = {
  Enter: 'Enter',
  Space: 'Space',
  Tab: 'Tab',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Del',
  Insert: 'Ins',
  Home: 'Home',
  End: 'End',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -',
  NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /',
};

const MAC_KEY_LABELS: Record<string, string> = {
  Enter: 'Return',
  Backspace: 'Delete',
  Delete: 'Fwd Del',
};

export function keyLabel(code: string, platform: Platform): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (platform === 'mac' && MAC_KEY_LABELS[code]) return MAC_KEY_LABELS[code];
  return KEY_LABELS[code] ?? code;
}

const MODIFIERS: Record<Platform, Record<'ctrl' | 'alt' | 'shift' | 'meta', Keycap>> = {
  mac: {
    ctrl: { label: '⌃', name: 'Control', code: 'ControlLeft' },
    alt: { label: '⌥', name: 'Option', code: 'AltLeft' },
    shift: { label: '⇧', name: 'Shift', code: 'ShiftLeft' },
    meta: { label: '⌘', name: 'Command', code: 'MetaLeft' },
  },
  win: {
    ctrl: { label: 'Ctrl', code: 'ControlLeft' },
    alt: { label: 'Alt', code: 'AltLeft' },
    shift: { label: 'Shift', code: 'ShiftLeft' },
    meta: { label: 'Win', code: 'MetaLeft' },
  },
};

/** The order each platform writes modifiers in: ⌃⌥⇧⌘ on macOS, Ctrl Alt Shift on Windows. */
const MODIFIER_ORDER: Record<Platform, ('ctrl' | 'alt' | 'shift' | 'meta')[]> = {
  mac: ['ctrl', 'alt', 'shift', 'meta'],
  win: ['ctrl', 'alt', 'shift', 'meta'],
};

/** The keycaps to press for a binding, in the order people say them. */
export function keycaps(binding: Binding, platform: Platform): Keycap[] {
  if (binding.kind === 'double') {
    const cap =
      binding.key === 'Shift' ? MODIFIERS[platform].shift : MODIFIERS[platform].ctrl;
    return [cap, cap];
  }
  if (binding.kind === 'seq') {
    return binding.codes.map((code) => ({ label: keyLabel(code, platform), code }));
  }
  const caps = MODIFIER_ORDER[platform].filter((m) => binding[m]).map((m) => MODIFIERS[platform][m]);
  caps.push({ label: keyLabel(binding.code, platform), code: binding.code });
  return caps;
}

/** Plain text such as "⌥ ⌘ L" or "Ctrl + Alt + L", for the card and for screen readers. */
export function bindingText(binding: Binding, platform: Platform): string {
  const caps = keycaps(binding, platform);
  if (binding.kind === 'double') return `${caps[0]?.name ?? caps[0]?.label} twice`;
  if (binding.kind === 'seq') return caps.map((cap) => cap.label).join(' then ');
  return caps.map((cap) => cap.label).join(platform === 'mac' ? ' ' : ' + ');
}
