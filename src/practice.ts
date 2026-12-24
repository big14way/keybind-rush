import type { DeckEntry, Platform } from './engine/types.ts';

const validId = /^[A-Za-z0-9_.$-]{1,80}$/;

function encodePart(value: string): string {
  return encodeURIComponent(value).replaceAll('.', '%2E');
}

export function practiceQuery(deck: string, platform: Platform, ids: readonly string[]): string {
  const selected: string[] = [];
  const seen = new Set<string>();

  for (const id of ids.slice(0, 3)) {
    if (!validId.test(id) || seen.has(id)) continue;
    selected.push(id);
    seen.add(id);
  }

  if (selected.length === 0) return '';
  return `?deck=${encodeURIComponent(deck)}&keymap=${platform}&practice=${selected.map(encodePart).join('.')}`;
}

export function practiceEntries(value: string | null, entries: readonly DeckEntry[]): DeckEntry[] {
  if (value === null || value.length === 0 || value.length > 300) return [];

  try {
    const byId = new Map<string, DeckEntry>();
    for (const entry of entries) {
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
    }

    const parts = value.split('.');
    const result: DeckEntry[] = [];
    const seen = new Set<string>();
    let index = 0;

    while (index < parts.length && result.length < 3) {
      let match: DeckEntry | undefined;
      let matchEnd = index;
      let id = '';

      for (let end = index; end < parts.length; end += 1) {
        id = end === index ? parts[end]! : `${id}.${parts[end]}`;
        const candidate = byId.get(id);
        if (candidate) {
          match = candidate;
          matchEnd = end;
        }
      }

      if (!match) {
        index += 1;
        continue;
      }

      if (!seen.has(match.id)) {
        result.push(match);
        seen.add(match.id);
      }
      index = matchEnd + 1;
    }

    return result;
  } catch {
    return [];
  }
}