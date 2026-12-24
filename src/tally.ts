export interface PromptTally {
  /** Times the prompt was shown and then answered or skipped. */
  asked: number;
  /** Answered before the hint. */
  fromMemory: number;
  /** Answered after the hint was showing. */
  hinted: number;
  /** Not answered before the game moved on. */
  skipped: number;
}

/** Entry id -> its counts. */
export type DeckTally = Record<string, PromptTally>;

/** Day (as dayOf in src/store.ts gives it, "2026-12-24") -> deck id -> counts. */
export type Tallies = Record<string, Record<string, DeckTally>>;

export interface TallyRecord {
  id: string;
  outcome: 'hit' | 'hinted' | 'skipped';
}

export interface HardRow extends PromptTally {
  id: string;
}

const KEY = 'keybind-rush.tally.v1';

export function addRound(tallies: Tallies, day: string, deck: string, records: readonly TallyRecord[]): Tallies {
  if (records.length === 0) return tallies;

  const existingDay = Object.hasOwn(tallies, day) ? tallies[day] : undefined;
  const existingDeck = existingDay && Object.hasOwn(existingDay, deck) ? existingDay[deck] : undefined;
  const updatedDeck: DeckTally = { ...existingDeck };

  for (const record of records) {
    const previous = Object.hasOwn(updatedDeck, record.id)
      ? updatedDeck[record.id]!
      : { asked: 0, fromMemory: 0, hinted: 0, skipped: 0 };
    updatedDeck[record.id] = {
      asked: previous.asked + 1,
      fromMemory: previous.fromMemory + (record.outcome === 'hit' ? 1 : 0),
      hinted: previous.hinted + (record.outcome === 'hinted' ? 1 : 0),
      skipped: previous.skipped + (record.outcome === 'skipped' ? 1 : 0),
    };
  }

  const updatedDay = { ...existingDay, [deck]: updatedDeck };
  return { ...tallies, [day]: updatedDay };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export function loadTallies(storage: Pick<Storage, 'getItem'> = localStorage): Tallies {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    if (!isRecord(parsed)) return {};

    const days: Array<[string, Record<string, DeckTally>]> = [];
    for (const [day, rawDay] of Object.entries(parsed)) {
      if (!isRecord(rawDay)) continue;

      const decks: Array<[string, DeckTally]> = [];
      for (const [deck, rawDeck] of Object.entries(rawDay)) {
        if (!isRecord(rawDeck)) continue;

        const prompts: Array<[string, PromptTally]> = [];
        for (const [id, rawPrompt] of Object.entries(rawDeck)) {
          if (!isRecord(rawPrompt)) continue;
          const prompt = {
            asked: cleanCount(rawPrompt.asked),
            fromMemory: cleanCount(rawPrompt.fromMemory),
            hinted: cleanCount(rawPrompt.hinted),
            skipped: cleanCount(rawPrompt.skipped),
          };
          if (prompt.asked > 0) prompts.push([id, prompt]);
        }

        if (prompts.length > 0) decks.push([deck, Object.fromEntries(prompts)]);
      }

      if (decks.length > 0) days.push([day, Object.fromEntries(decks)]);
    }

    return Object.fromEntries(days);
  } catch {
    return {};
  }
}

export function saveTallies(tallies: Tallies, storage: Pick<Storage, 'setItem'> = localStorage): Tallies {
  try {
    storage.setItem(KEY, JSON.stringify(tallies));
  } catch {
    // Storage full or blocked: the tallies are just not kept.
  }
  return tallies;
}

export function dropDay(tallies: Tallies, day: string): Tallies {
  if (!Object.hasOwn(tallies, day)) return tallies;
  const updated = { ...tallies };
  delete updated[day];
  return updated;
}

export function hardest(deck: DeckTally | undefined, minAsked = 3, limit = 5): HardRow[] {
  if (!deck || limit <= 0) return [];

  return Object.entries(deck)
    .filter(([, tally]) => tally.asked >= minAsked)
    .map(([id, tally]) => ({ id, ...tally }))
    .sort((a, b) => {
      const aShare = a.asked === 0 ? 0 : a.fromMemory / a.asked;
      const bShare = b.asked === 0 ? 0 : b.fromMemory / b.asked;
      return aShare - bShare || b.asked - a.asked || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    })
    .slice(0, limit);
}

export function tallyCsv(tallies: Tallies, nameOf: (deck: string, id: string) => string): string {
  const header = 'day,deck,id,name,asked,from_memory,hinted,skipped';
  const csvField = (value: string | number): string => {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines: string[] = [];

  for (const day of Object.keys(tallies).sort()) {
    const decks = tallies[day]!;
    for (const deck of Object.keys(decks).sort()) {
      const prompts = decks[deck]!;
      for (const id of Object.keys(prompts).sort()) {
        const tally = prompts[id]!;
        const name = nameOf(deck, id);
        const safeName = /^[=+\-@]/.test(name) ? `'${name}` : name;
        lines.push([
          day,
          deck,
          id,
          safeName,
          tally.asked,
          tally.fromMemory,
          tally.hinted,
          tally.skipped,
        ].map(csvField).join(','));
      }
    }
  }

  return [header, ...lines].join('\r\n') + '\r\n';
}