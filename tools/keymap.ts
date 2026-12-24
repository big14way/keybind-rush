// Reads JetBrains keymap XML files and turns their shortcuts into the bindings the game uses.
// No dependencies: the keymap files are flat enough for a small scanner.

import type { Binding, Chord, Platform } from '../src/engine/types.ts';

/** A shortcut as written in a keymap file, normalised: sorted lower-case modifiers, upper-case key. */
export type Keystroke = string;

export interface RawShortcut {
  /** Normalised keystroke, or the gesture as written (for example "shift SHIFT"). */
  first: Keystroke;
  /** Present for two-step shortcuts such as "press A, then B". The game does not use these. */
  second?: Keystroke;
  gesture?: 'dblClick' | 'hold';
}

export type Keymap = Map<string, RawShortcut[]>;

const MODIFIER_NAMES: Record<string, 'ctrl' | 'meta' | 'alt' | 'shift'> = {
  control: 'ctrl',
  ctrl: 'ctrl',
  meta: 'meta',
  alt: 'alt',
  shift: 'shift',
};

/** "control shift A" and "shift ctrl a" both become "ctrl shift A". */
export function normaliseKeystroke(text: string): Keystroke {
  const parts = text.trim().split(/\s+/);
  const key = parts.pop();
  if (!key) throw new Error(`Empty keystroke: "${text}"`);
  const modifiers = new Set<string>();
  for (const part of parts) {
    const modifier = MODIFIER_NAMES[part.toLowerCase()];
    if (!modifier) throw new Error(`Unknown modifier "${part}" in "${text}"`);
    modifiers.add(modifier);
  }
  return [...[...modifiers].sort(), key.toUpperCase()].join(' ');
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag);
  return match?.[1];
}

/** Parses one keymap file into action id -> keyboard shortcuts. Mouse shortcuts are ignored. */
export function parseKeymap(xml: string): Keymap {
  const keymap: Keymap = new Map();
  const withoutComments = xml.replace(/<!--[\s\S]*?-->/g, '');
  const actionPattern = /<action\s+id\s*=\s*"([^"]+)"\s*(?:\/>|>([\s\S]*?)<\/action>)/g;
  for (const action of withoutComments.matchAll(actionPattern)) {
    const id = action[1];
    if (id === undefined) continue;
    const body = action[2] ?? '';
    const shortcuts: RawShortcut[] = [];
    for (const tag of body.matchAll(/<(keyboard-shortcut|keyboard-gesture-shortcut)\b[^>]*>/g)) {
      const text = tag[0];
      if (tag[1] === 'keyboard-shortcut') {
        const first = attribute(text, 'first-keystroke');
        if (!first) continue;
        const second = attribute(text, 'second-keystroke');
        shortcuts.push({
          first: normaliseKeystroke(first),
          ...(second ? { second: normaliseKeystroke(second) } : {}),
        });
      } else {
        const keystroke = attribute(text, 'keystroke');
        const modifier = attribute(text, 'modifier');
        if (keystroke && (modifier === 'dblClick' || modifier === 'hold')) {
          shortcuts.push({ first: keystroke, gesture: modifier });
        }
      }
    }
    // A later <action> with the same id replaces the earlier one, as in the IDE.
    keymap.set(id, shortcuts);
  }
  return keymap;
}

/**
 * The rule the IDE applies to shortcuts the macOS keymap inherits from the default one:
 * Ctrl and Cmd change places. See MacOSDefaultKeymap.kt in intellij-community.
 */
export function swapCtrlAndMeta(keystroke: Keystroke): Keystroke {
  const parts = keystroke.split(' ');
  const key = parts.pop() ?? '';
  const swapped = parts.map((m) => (m === 'ctrl' ? 'meta' : m === 'meta' ? 'ctrl' : m));
  return [...swapped.sort(), key].join(' ');
}

/** Shortcuts of one action on one platform, in the order the keymap lists them. */
export function shortcutsFor(
  actionId: string,
  platform: Platform,
  defaults: Keymap,
  mac: Keymap,
): RawShortcut[] {
  if (platform === 'win') return defaults.get(actionId) ?? [];
  const own = mac.get(actionId);
  if (own) return own;
  return (defaults.get(actionId) ?? []).map((shortcut) =>
    shortcut.gesture
      ? shortcut
      : {
          first: swapCtrlAndMeta(shortcut.first),
          ...(shortcut.second ? { second: swapCtrlAndMeta(shortcut.second) } : {}),
        },
  );
}

/** Java key names used in keymap files -> KeyboardEvent.code values. */
const KEY_CODES: Record<string, string> = {
  ENTER: 'Enter',
  SPACE: 'Space',
  TAB: 'Tab',
  ESCAPE: 'Escape',
  BACK_SPACE: 'Backspace',
  DELETE: 'Delete',
  INSERT: 'Insert',
  HOME: 'Home',
  END: 'End',
  PAGE_UP: 'PageUp',
  PAGE_DOWN: 'PageDown',
  UP: 'ArrowUp',
  DOWN: 'ArrowDown',
  LEFT: 'ArrowLeft',
  RIGHT: 'ArrowRight',
  SLASH: 'Slash',
  BACK_SLASH: 'Backslash',
  OPEN_BRACKET: 'BracketLeft',
  CLOSE_BRACKET: 'BracketRight',
  COMMA: 'Comma',
  PERIOD: 'Period',
  SEMICOLON: 'Semicolon',
  QUOTE: 'Quote',
  BACK_QUOTE: 'Backquote',
  MINUS: 'Minus',
  EQUALS: 'Equal',
  ADD: 'NumpadAdd',
  SUBTRACT: 'NumpadSubtract',
  MULTIPLY: 'NumpadMultiply',
  DIVIDE: 'NumpadDivide',
};

export function keyNameToCode(name: string): string | undefined {
  if (/^[A-Z]$/.test(name)) return `Key${name}`;
  if (/^[0-9]$/.test(name)) return `Digit${name}`;
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(name)) return name;
  return KEY_CODES[name];
}

export function keystrokeToChord(keystroke: Keystroke): Chord | undefined {
  const parts = keystroke.split(' ');
  const key = parts.pop() ?? '';
  const code = keyNameToCode(key);
  if (!code) return undefined;
  return {
    kind: 'chord',
    code,
    meta: parts.includes('meta'),
    ctrl: parts.includes('ctrl'),
    alt: parts.includes('alt'),
    shift: parts.includes('shift'),
  };
}

/** Turns a keymap shortcut into a game binding, or says why the game cannot use it. */
export function toBinding(shortcut: RawShortcut): Binding | { unusable: string } {
  if (shortcut.second) return { unusable: 'two-step shortcut' };
  if (shortcut.gesture) {
    if (shortcut.gesture !== 'dblClick') return { unusable: 'press-and-hold gesture' };
    const key = shortcut.first.trim().split(/\s+/).pop()?.toUpperCase();
    if (key === 'SHIFT') return { kind: 'double', key: 'Shift' };
    if (key === 'CONTROL') return { kind: 'double', key: 'Control' };
    return { unusable: `gesture on ${key ?? 'unknown key'}` };
  }
  return keystrokeToChord(shortcut.first) ?? { unusable: `no key code for "${shortcut.first}"` };
}

/** Action names from ActionsBundle.properties: `action.<id>.text=<name>`. */
export function parseActionNames(properties: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of properties.split(/\r?\n/)) {
    const match = /^action\.(.+?)\.text=(.*)$/.exec(line);
    if (!match || match[1] === undefined || match[2] === undefined) continue;
    const name = match[2]
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/_/g, '') // menu mnemonic marker
      .replace(/\u2026/g, '') // trailing ellipsis on actions that open a dialog
      .trim();
    names.set(match[1], name);
  }
  return names;
}
