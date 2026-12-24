import { describe, expect, it } from 'vitest';
import { ARENA_ENTRIES, ARENA_KIT } from '../src/decks/arena.ts';
import { DECKS } from '../src/decks/index.ts';
import { decodeCard, encodeCard } from '../src/card-link.ts';

describe('Arena deck', () => {
  it('puts every ability on its own key', () => {
    expect(new Set(ARENA_KIT.map((a) => a.code)).size).toBe(ARENA_KIT.length);
    expect(new Set(ARENA_KIT.map((a) => a.name)).size).toBe(ARENA_KIT.length);
  });

  it('has only combos of two to four kit keys, with no key twice in a row', () => {
    const kitCodes = new Set(ARENA_KIT.map((a) => a.code));
    for (const entry of ARENA_ENTRIES) {
      expect(entry.keys.kind).toBe('seq');
      if (entry.keys.kind !== 'seq') continue;
      const codes = entry.keys.codes;
      expect(codes.length).toBeGreaterThanOrEqual(2);
      expect(codes.length).toBeLessThanOrEqual(4);
      expect(codes.every((code) => kitCodes.has(code))).toBe(true);
      // Holding a key repeats it, and the game ignores repeats, so a doubled key would be a trap.
      expect(codes.every((code, index) => code !== codes[index - 1])).toBe(true);
      expect(entry.tier).toBe(codes.length - 1);
    }
  });

  it('has no two combos with the same title, id or keys', () => {
    const unique = (values: string[]) => new Set(values).size === values.length;
    expect(unique(ARENA_ENTRIES.map((e) => e.id))).toBe(true);
    expect(unique(ARENA_ENTRIES.map((e) => e.name))).toBe(true);
    expect(unique(ARENA_ENTRIES.map((e) => (e.keys.kind === 'seq' ? e.keys.codes.join(' ') : '')))).toBe(true);
  });

  it('uses every ability, so the whole kit has to be learned', () => {
    const used = new Set(ARENA_ENTRIES.flatMap((e) => (e.keys.kind === 'seq' ? e.keys.codes : [])));
    expect(ARENA_KIT.every((a) => used.has(a.code))).toBe(true);
  });

  it('is the same on both keymaps and its ids fit on a take-home card', () => {
    expect(DECKS.arena.entries.mac).toBe(DECKS.arena.entries.win);
    const ids = ARENA_ENTRIES.slice(0, 3).map((e) => e.id);
    const card = decodeCard(encodeCard({ platform: 'win', deck: 'arena', name: 'ACE', score: 900, ids }));
    expect(card?.ids).toEqual(ids);
  });
});
