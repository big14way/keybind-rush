import { DECKS, isDeckId } from './index.ts';

/** A prompt's name from its id, on either keymap; the id itself if the deck no longer has it. */
export function entryName(deck: string, id: string): string {
  if (!isDeckId(deck)) return id;
  const { mac, win } = DECKS[deck].entries;
  return (mac.find((entry) => entry.id === id) ?? win.find((entry) => entry.id === id))?.name ?? id;
}
