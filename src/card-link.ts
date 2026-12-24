import type { Platform } from './engine/types.ts';

export interface CardData {
  platform: Platform;
  deck: string;
  name: string;
  score: number;
  ids: string[];
}

function encodePart(value: string): string {
  return encodeURIComponent(value).replaceAll('.', '%2E');
}

export function encodeCard(data: CardData): string {
  return [
    'v1',
    data.platform,
    data.deck,
    String(data.score),
    encodePart(data.name),
    ...data.ids.slice(0, 3).map(encodePart),
  ].join('.');
}

export function decodeCard(fragment: string): CardData | null {
  try {
    const parts = (fragment.startsWith('#') ? fragment.slice(1) : fragment).split('.');
    if (parts.length < 6 || parts.length > 8) return null;

    const [version, platform, deck, rawScore, rawName, ...rawIds] = parts;
    if (version !== 'v1') return null;
    if (platform !== 'mac' && platform !== 'win') return null;
    if (!deck || !/^[a-z0-9-]{1,20}$/.test(deck)) return null;
    if (!rawScore || !/^[0-9]+$/.test(rawScore)) return null;
    const score = Number(rawScore);
    if (score > 9999999) return null;
    if (rawIds.length < 1 || rawIds.length > 3) return null;

    const name = decodeURIComponent(rawName ?? '').slice(0, 12);
    const ids = rawIds.map((id) => decodeURIComponent(id));
    if (ids.some((id) => !/^[A-Za-z0-9_.$-]{1,80}$/.test(id))) return null;

    return { platform, deck, name, score, ids };
  } catch {
    return null;
  }
}