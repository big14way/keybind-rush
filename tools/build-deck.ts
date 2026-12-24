// Builds the IDE deck for both keymaps from JetBrains' keymap files, a curated list of action ids,
// and what is known about which shortcuts a browser hands to a page.

import type { Binding, DeckEntry, Platform, Reach, Tier } from '../src/engine/types.ts';
import {
  type Keymap,
  type Keystroke,
  normaliseKeystroke,
  shortcutsFor,
  toBinding,
} from './keymap.ts';

export interface CuratedAction {
  id: string;
  tier: Tier;
  group: string;
  effect: string;
  blurb: string;
  /** Only for actions whose name is not in ActionsBundle.properties. */
  name?: string;
}

export interface DeliveryTable {
  platform: Platform;
  results: Record<string, 'delivered' | 'taken' | 'browser' | 'os' | 'extension'>;
  browser?: string;
  neverSent?: Record<string, string>;
}

export interface Excluded {
  id: string;
  name: string;
  platform: Platform;
  shortcut: string;
  reason: string;
}

export interface BuiltDeck {
  entries: Record<Platform, DeckEntry[]>;
  excluded: Excluded[];
}

/**
 * Shortcuts Chromium keeps for itself in an ordinary tab and never offers to the page
 * (kReservedCommandIds in chrome/browser/ui/accelerator_table.cc and IsReservedCommandOrKey in
 * chrome/browser/ui/browser_command_controller.cc, chromium commit a07a2f8a64c5). The same source
 * says none are reserved in an app window, and on Windows and Linux none except leaving
 * fullscreen are reserved in fullscreen.
 */
const BROWSER_RESERVED: Record<Platform, Keystroke[]> = {
  win: [
    'ctrl W', 'ctrl shift W', 'ctrl F4', 'ctrl T', 'ctrl N', 'ctrl shift N', 'ctrl shift T',
    'ctrl TAB', 'ctrl shift TAB', 'ctrl PAGE_DOWN', 'ctrl PAGE_UP',
  ],
  mac: [
    'meta W', 'meta shift W', 'meta T', 'meta N', 'meta shift N', 'meta shift T',
    'ctrl TAB', 'ctrl shift TAB', 'alt meta RIGHT', 'alt meta LEFT',
    'meta shift CLOSE_BRACKET', 'meta shift OPEN_BRACKET',
  ],
};

/** Shortcuts the operating system or the keyboard itself makes unusable for a booth game. */
function systemBlock(keystroke: Keystroke, platform: Platform): string | undefined {
  const parts = keystroke.split(' ');
  const key = parts.pop() ?? '';
  const mods = parts.join(' ');
  if (key === 'INSERT') return 'many keyboards have no Insert key';
  if (platform === 'win') {
    if (mods === 'alt' && key === 'F4') return 'Windows closes the window';
    if (mods === 'alt' && (key === 'SPACE' || key === 'TAB' || key === 'ESCAPE')) return 'Windows takes it';
    if (mods === 'alt ctrl' && ['LEFT', 'RIGHT', 'UP', 'DOWN'].includes(key)) {
      return 'some graphics drivers rotate the display';
    }
    if (mods === 'alt ctrl' && key === 'DELETE') return 'Windows takes it';
  } else {
    if (key === 'Q' && parts.includes('meta')) return 'macOS quits the browser';
    if (mods === 'meta' && (key === 'SPACE' || key === 'TAB' || key === 'BACK_QUOTE' || key === 'H' || key === 'M')) {
      return 'macOS takes it';
    }
    if (mods === 'ctrl' && ['LEFT', 'RIGHT', 'UP', 'DOWN'].includes(key)) return 'macOS Mission Control takes it';
  }
  return undefined;
}

const DELIVERY_REASON: Record<string, string> = {
  browser: 'measured: the browser acted on it and the page got nothing',
  os: 'measured: macOS took it and the page got nothing',
  extension: 'measured: a browser extension on the test machine took it',
};

interface Verdict {
  reach?: Reach;
  reason?: string;
}

interface NormalizedDeliveryTable {
  results: Map<Keystroke, DeliveryTable['results'][string]>;
  browser?: string;
}

function judgeWindows(keystroke: Keystroke, delivery: NormalizedDeliveryTable[]): Verdict {
  const blocked = systemBlock(keystroke, 'win');
  if (blocked) return { reason: blocked };

  const reserved = BROWSER_RESERVED.win.includes(keystroke);
  if (delivery.length === 0) return reserved ? { reach: 'app' } : { reach: 'tab' };

  const listed = delivery.flatMap((table) => {
    const result = table.results.get(keystroke);
    return result === undefined ? [] : [{ table, result }];
  });
  // The browser keeps a reserved shortcut only while it has a use for it: "reopen closed tab" reached
  // the page in the measurement because the newly opened test browser had no closed tab. A booth
  // browser may have one, so a reserved shortcut stays out of an ordinary tab whatever was measured.
  if (reserved) return { reach: 'app' };
  if (listed.length > 0 && listed.every(({ result }) => result === 'delivered')) return { reach: 'tab' };

  const taken = listed.filter(({ result }) => result === 'taken');
  if (taken.length > 0) {
    const names = taken.map(({ table }) => table.browser?.split(',')[0]?.trim() || 'the browser').join(' and ');
    return { reason: `measured: ${names} on Windows acted on it and the page got nothing` };
  }
  return { reason: 'not measured yet on Windows' };
}

function judge(
  keystroke: Keystroke,
  platform: Platform,
  delivery: Map<Keystroke, string>,
  winDelivery: NormalizedDeliveryTable[],
): Verdict {
  if (platform === 'win') return judgeWindows(keystroke, winDelivery);

  const blocked = systemBlock(keystroke, platform);
  if (blocked) return { reason: blocked };
  if (BROWSER_RESERVED[platform].includes(keystroke)) return { reach: 'app' };
  const measured = delivery.get(keystroke);
  if (measured === 'delivered') return { reach: 'tab' };
  if (measured) return { reason: DELIVERY_REASON[measured] ?? measured };
  return { reason: 'not measured yet on macOS' };
}

export function buildIdeDeck(input: {
  curated: CuratedAction[];
  defaults: Keymap;
  mac: Keymap;
  names: Map<string, string>;
  macDelivery: DeliveryTable;
  winDelivery?: DeliveryTable[];
}): BuiltDeck {
  const delivery = new Map<Keystroke, string>();
  for (const [keystroke, result] of Object.entries(input.macDelivery.results)) {
    delivery.set(normaliseKeystroke(keystroke), result);
  }
  const winDelivery = (input.winDelivery ?? []).map((table) => {
    const results = new Map<Keystroke, DeliveryTable['results'][string]>();
    for (const [keystroke, result] of Object.entries(table.results)) {
      results.set(normaliseKeystroke(keystroke), result);
    }
    return { results, browser: table.browser };
  });

  const entries: Record<Platform, DeckEntry[]> = { mac: [], win: [] };
  const excluded: Excluded[] = [];

  for (const action of input.curated) {
    const name = action.name ?? input.names.get(action.id);
    if (!name) throw new Error(`No name for action "${action.id}": add "name" to the curated list`);

    for (const platform of ['mac', 'win'] as const) {
      const shortcuts = shortcutsFor(action.id, platform, input.defaults, input.mac);
      if (shortcuts.length === 0) {
        throw new Error(`Action "${action.id}" has no ${platform} shortcut in the keymap files`);
      }
      const usable: { binding: Binding; reach: Reach }[] = [];
      const reasons: string[] = [];
      for (const shortcut of shortcuts) {
        const binding = toBinding(shortcut);
        if ('unusable' in binding) {
          reasons.push(`${shortcut.first}: ${binding.unusable}`);
          continue;
        }
        if (binding.kind === 'double') {
          usable.push({ binding, reach: 'tab' });
          continue;
        }
        const verdict = judge(shortcut.first, platform, delivery, winDelivery);
        if (verdict.reach) usable.push({ binding, reach: verdict.reach });
        else reasons.push(`${shortcut.first}: ${verdict.reason}`);
      }

      // The answer shown to the player is the keymap's first shortcut, so it must be usable itself.
      const first = shortcuts[0];
      const primary = usable[0];
      const firstBinding = first ? toBinding(first) : undefined;
      const primaryIsFirst =
        primary !== undefined &&
        firstBinding !== undefined &&
        JSON.stringify(primary.binding) === JSON.stringify(firstBinding);
      if (!primary || !primaryIsFirst) {
        excluded.push({
          id: action.id,
          name,
          platform,
          shortcut: first?.first ?? '',
          reason: reasons[0]?.replace(/^[^:]*: /, '') ?? 'unusable',
        });
        continue;
      }
      entries[platform].push({
        id: action.id,
        name,
        blurb: action.blurb,
        group: action.group,
        tier: action.tier,
        effect: action.effect,
        keys: primary.binding,
        // Alternatives count only if they are reachable wherever the main binding is.
        also: usable
          .slice(1)
          .filter((u) => u.reach === 'tab' || primary.reach === 'app')
          .map((u) => u.binding),
        reach: primary.reach,
      });
    }
  }
  return { entries, excluded };
}

export function renderDeckModule(deck: BuiltDeck, meta: Record<string, string>): string {
  const lines = [
    '// GENERATED by tools/gen-deck.ts. Do not edit: run `pnpm deck`.',
    '// Shortcuts and names come from the JetBrains keymap files in vendor/jetbrains-keymaps.',
    '',
    "import type { DeckEntry, Platform } from '../engine/types.ts';",
    '',
    `export const IDE_DECK_SOURCE = ${JSON.stringify(meta, null, 2)} as const;`,
    '',
    `export const IDE_DECK: Record<Platform, DeckEntry[]> = ${JSON.stringify(deck.entries, null, 2)};`,
    '',
    'export interface ExcludedShortcut {',
    '  id: string;',
    '  name: string;',
    '  platform: Platform;',
    '  shortcut: string;',
    '  reason: string;',
    '}',
    '',
    `export const IDE_DECK_EXCLUDED: ExcludedShortcut[] = ${JSON.stringify(deck.excluded, null, 2)};`,
    '',
  ];
  return lines.join('\n');
}
