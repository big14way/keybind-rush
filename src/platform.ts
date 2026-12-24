import type { DeckEntry, Platform, Reach } from './engine/types.ts';

export function detectPlatform(userAgent: string, platformHint = ''): Platform {
  return /Mac|iPhone|iPad/i.test(`${platformHint} ${userAgent}`) ? 'mac' : 'win';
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
