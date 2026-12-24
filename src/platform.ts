import type { DeckEntry, Platform, Reach } from './engine/types.ts';

export function detectPlatform(userAgent: string, platformHint = ''): Platform {
  return /Mac|iPhone|iPad/i.test(`${platformHint} ${userAgent}`) ? 'mac' : 'win';
}

/** A Linux desktop. It uses the Windows keymap, but the system keeps a few shortcuts for itself. */
export function isLinux(userAgent: string, platformHint = ''): boolean {
  const text = `${platformHint} ${userAgent}`;
  return /Linux|X11|CrOS/i.test(text) && !/Android/i.test(text);
}

/**
 * Ctrl+Alt+F1 to F12 switch consoles on Linux, and the display server takes them before any program.
 * Measured for Ctrl+Alt+F7 (data/delivery/linux-chrome-*.json): the page got Ctrl and Alt and no F7.
 */
export function takenByLinux(entry: DeckEntry): boolean {
  const keys = entry.keys;
  return keys.kind === 'chord' && keys.ctrl && keys.alt && /^F\d+$/.test(keys.code);
}

export interface KeyboardFacts {
  /** F1 to F12 work without holding Fn. */
  functionKeys: boolean;
  /** The keyboard has Delete, Home, End, Page Up and Page Down keys. */
  navigationKeys: boolean;
}

const NAVIGATION = new Set(['Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown']);

function needs(entry: DeckEntry): { functionKey: boolean; navigationKey: boolean } {
  const codes = [entry.keys, ...entry.also].flatMap((b) => (b.kind === 'chord' ? [b.code] : []));
  const main = entry.keys.kind === 'chord' ? entry.keys.code : '';
  return {
    functionKey: /^F\d+$/.test(main),
    navigationKey: NAVIGATION.has(main) || (main === '' && codes.some((c) => NAVIGATION.has(c))),
  };
}

/** The prompts this machine can actually answer. */
export function playable(
  entries: readonly DeckEntry[],
  reach: Reach,
  keyboard: KeyboardFacts,
): DeckEntry[] {
  return entries.filter((entry) => {
    if (entry.reach === 'app' && reach !== 'app') return false;
    const need = needs(entry);
    if (need.functionKey && !keyboard.functionKeys) return false;
    if (need.navigationKey && !keyboard.navigationKeys) return false;
    return true;
  });
}

/** The browser's Keyboard Lock call, where there is one (Chrome and Edge; not Safari, Firefox or Brave). */
export function keyboardLock(nav: object = navigator): (() => Promise<void>) | null {
  const keyboard = (nav as { keyboard?: { lock?: (codes?: string[]) => Promise<void> } }).keyboard;
  return typeof keyboard?.lock === 'function' ? () => keyboard.lock!() : null;
}
