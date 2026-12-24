export const NAME_LIMIT = 12;

export function cleanName(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, NAME_LIMIT);
}

export function fold(text: string): string {
  return text
    .toUpperCase()
    .replace(/[0134578]/g, (digit) => ({ '0': 'O', '1': 'I', '3': 'E', '4': 'A', '5': 'S', '7': 'T', '8': 'B' })[digit] ?? digit)
    .replace(/[^A-Z]/g, '');
}

export const ANYWHERE = [
  'FUCK', 'SHIT', 'BITCH', 'CUNT', 'NIGGER', 'NIGGA', 'FAGGOT', 'WHORE', 'PUSSY', 'DICKHEAD', 'ASSHOLE', 'BASTARD',
  'HITLER', 'PENIS', 'VAGINA', 'WANKER', 'SLUT', 'RETARD', 'TWAT', 'JIZZ', 'KKK',
] as const;

export const WHOLE = [
  'ASS', 'COCK', 'FAG', 'CUM', 'TIT', 'TITS', 'SEX', 'RAPE', 'RAPIST', 'ANAL', 'ANUS', 'HOE', 'PISS', 'KYS', 'NIG',
  'NAZI', 'PORN', 'PORNO', 'PEDO',
] as const;

function spellings(text: string): string[] {
  return [text, text.replace(/([A-Z])\1+/g, '$1'), text.replace(/([A-Z])\1{2,}/g, '$1$1')];
}

export function isRude(name: string, extra: readonly string[] = []): boolean {
  const parts = name.split(/[ _-]/).filter((part) => /[A-Z]/i.test(part)).map(fold);
  const joined = parts.join('');
  const extraWords = extra.map(fold).filter((word) => word.length >= 3);
  const joinedSpellings = spellings(joined);
  const joinedWholeSpellings = [joined, joined.replace(/([A-Z])\1{2,}/g, '$1$1')];

  if (
    joinedSpellings.some((text) =>
      ANYWHERE.some((word) => text.includes(word)) || extraWords.some((word) => text.includes(word)),
    )
  ) {
    return true;
  }

  const wholeWords: readonly string[] = WHOLE;
  return [...joinedWholeSpellings, ...parts.flatMap(spellings)].some((text) => wholeWords.includes(text));
}

export function safeName(typed: string, extra: readonly string[], fallback: () => string): string {
  const name = cleanName(typed);
  return name !== '' && !isRude(name, extra) ? name : fallback();
}