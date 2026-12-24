import { describe, expect, it } from 'vitest';
import { decodeCard, encodeCard } from '../src/card-link.ts';
import type { CardData } from '../src/card-link.ts';

describe('card links', () => {
  it.each(['mac', 'win'] as const)('round trips a %s card', (platform) => {
    const card: CardData = {
      platform,
      deck: 'ide',
      name: 'Ada Lovelace',
      score: 12345,
      ids: ['ReformatCode'],
    };
    expect(decodeCard(encodeCard(card))).toEqual(card);
  });

  it('encodes dots in the name and ids, while preserving allowed dollar signs', () => {
    const card: CardData = {
      platform: 'mac',
      deck: 'arena-deck',
      name: 'Zoë Doe.',
      score: 7,
      ids: ['Refactorings.QuickListPopupAction', '$Undo'],
    };
    const encoded = encodeCard(card);
    expect(encoded).toBe('v1.mac.arena-deck.7.Zo%C3%AB%20Doe%2E.Refactorings%2EQuickListPopupAction.%24Undo');
    expect(decodeCard(encoded)).toEqual(card);
  });

  it('supports an empty name and one, two, or three ids', () => {
    for (const ids of [['Find'], ['Find', '$Undo'], ['Find', '$Undo', 'QuickList']]) {
      const card: CardData = { platform: 'win', deck: 'ide', name: '', score: 0, ids };
      expect(decodeCard(encodeCard(card))).toEqual(card);
    }
  });

  it('drops ids after the first three when encoding', () => {
    const card: CardData = {
      platform: 'mac', deck: 'ide', name: 'Player', score: 1,
      ids: ['First', 'Second', 'Third', 'Fourth'],
    };
    expect(decodeCard(encodeCard(card))).toEqual({ ...card, ids: card.ids.slice(0, 3) });
  });

  it('accepts a leading hash and truncates the decoded name to 12 characters', () => {
    expect(decodeCard('#v1.mac.ide.42.abcdefghijklmnop.ReformatCode')).toEqual({
      platform: 'mac', deck: 'ide', score: 42, name: 'abcdefghijkl', ids: ['ReformatCode'],
    });
  });

  it.each([
    ['unknown version', 'v2.mac.ide.1.name.id'],
    ['unknown platform', 'v1.linux.ide.1.name.id'],
    ['empty deck', 'v1.mac..1.name.id'],
    ['uppercase deck', 'v1.mac.IDE.1.name.id'],
    ['invalid deck character', 'v1.mac.ide_.1.name.id'],
    ['deck longer than 20 characters', 'v1.mac.abcdefghijklmnopqrstu.1.name.id'],
    ['negative score', 'v1.mac.ide.-1.name.id'],
    ['score in exponent notation', 'v1.mac.ide.1e2.name.id'],
    ['non-digit score', 'v1.mac.ide.one.name.id'],
    ['score above the maximum', 'v1.mac.ide.10000000.name.id'],
    ['no ids', 'v1.mac.ide.1.name'],
    ['four ids', 'v1.mac.ide.1.name.a.b.c.d'],
    ['empty id', 'v1.mac.ide.1.name.'],
    ['id with invalid characters', 'v1.mac.ide.1.name.id!'],
    ['id longer than 80 characters', `v1.mac.ide.1.name.${'a'.repeat(81)}`],
    ['broken percent encoding in name', 'v1.mac.ide.1.%'],
    ['broken percent encoding in id', 'v1.mac.ide.1.name.%ZZ'],
  ])('returns null for %s', (_description, fragment) => {
    expect(decodeCard(fragment)).toBeNull();
  });
});