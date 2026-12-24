import type { DeckEntry, Platform } from '../engine/types.ts';
import { type Ability, ARENA_ENTRIES, ARENA_KIT } from './arena.ts';
import { IDE_DECK } from './ide.generated.ts';

export type DeckId = 'ide' | 'arena';

export interface DeckInfo {
  id: DeckId;
  /** Shown to staff when they choose a deck. */
  title: string;
  /** The start screen's two-line headline, and the line under it. */
  headline: [string, string];
  lede: string;
  /** What the prompts are, for "58 real IDE shortcuts". */
  countLabel: string;
  /** Under the prompt before the first answer. */
  waiting: string;
  /** The same two lines for a phone or tablet, where answers are tapped. */
  ledeTouch: string;
  waitingTouch: string;
  entries: Record<Platform, readonly DeckEntry[]>;
  /** The abilities a player has to learn, for decks that make up their own bindings. */
  kit: readonly Ability[];
}

export const DECKS: Record<DeckId, DeckInfo> = {
  ide: {
    id: 'ide',
    title: 'IDE shortcuts (developer event)',
    headline: ['How many shortcuts', 'do your hands know?'],
    lede: 'An action appears. Press its shortcut. Stuck? Wait two seconds and the keys light up.',
    countLabel: 'real IDE shortcuts',
    waiting: 'Press the shortcut',
    ledeTouch: 'An action appears. Tap its shortcut out of four. Stuck? Wait two seconds and it lights up.',
    waitingTouch: 'Tap the right shortcut',
    entries: IDE_DECK,
    kit: [],
  },
  arena: {
    id: 'arena',
    title: 'Arena combos (fan event)',
    headline: ['Learn the kit.', 'Land the combos.'],
    lede: 'Press the abilities in order. Stuck? The keys light up.',
    countLabel: 'combos',
    waiting: 'Press the abilities in order',
    ledeTouch: 'Tap the abilities in order. Stuck? The keys light up.',
    waitingTouch: 'Tap the abilities in order',
    // The same keys on every keyboard.
    entries: { mac: ARENA_ENTRIES, win: ARENA_ENTRIES },
    kit: ARENA_KIT,
  },
};

export function isDeckId(value: unknown): value is DeckId {
  return value === 'ide' || value === 'arena';
}
