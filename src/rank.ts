import type { DeckId } from './decks/index.ts';

export interface Rank {
  /** 0 is the lowest of five levels, 4 the highest. */
  level: 0 | 1 | 2 | 3 | 4;
  title: string;
  /** How many more answers from memory reach the next level in a round of this length; null at the top level. */
  toNext: number | null;
  /** The next level's title; null at the top level. */
  nextTitle: string | null;
}

export const RANK_TITLES: Record<DeckId, readonly [string, string, string, string, string]> = {
  ide: ['Mouse Regular', 'Hint Reader', 'Shortcut Learner', 'Keyboard Regular', 'Keymap Native'],
  arena: ['Fresh Spawn', 'Key Finder', 'Combo Learner', 'Combo Regular', 'Kit Master'],
};

const BASE_THRESHOLDS = [1, 5, 10, 16] as const;

export function rankFor(deck: DeckId, fromMemory: number, seconds: number): Rank {
  const cleanedFromMemory = Number.isFinite(fromMemory) ? Math.max(0, Math.floor(fromMemory)) : 0;
  const roundSeconds = Number.isFinite(seconds) && seconds >= 1 ? seconds : 60;
  const thresholds: [number, number, number, number] = [0, 0, 0, 0];

  let previous: number | undefined;
  BASE_THRESHOLDS.forEach((threshold, index) => {
    const scaled = Math.max(1, Math.ceil(threshold * roundSeconds / 60));
    const current = previous === undefined ? scaled : Math.max(scaled, previous + 1);
    thresholds[index] = current;
    previous = current;
  });

  let level: Rank['level'] = 0;
  for (let index = 0; index < thresholds.length; index += 1) {
    const threshold = thresholds[index];
    if (threshold !== undefined && cleanedFromMemory >= threshold) level = (index + 1) as Rank['level'];
  }

  const titles = RANK_TITLES[deck];
  if (level === 4) {
    return { level, title: titles[level], toNext: null, nextTitle: null };
  }

  return {
    level,
    title: titles[level],
    toNext: thresholds[level] - cleanedFromMemory,
    nextTitle: titles[(level + 1) as 1 | 2 | 3 | 4],
  };
}