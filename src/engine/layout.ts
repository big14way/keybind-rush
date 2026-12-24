import type { Binding } from './types.ts';

export type KeyLayout = ReadonlyMap<string, string>;

const LETTER_CODES = new Set(
  Array.from({ length: 26 }, (_, index) => `Key${String.fromCharCode(65 + index)}`),
);
const PUNCTUATION_CODES = new Set([
  'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Backquote',
  'Comma', 'Period', 'Slash',
]);

const LETTER_ENTRIES = Array.from(LETTER_CODES, (code) => [code, code.slice(3).toLowerCase()] as const);

export const US_LAYOUT: KeyLayout = new Map([
  ...LETTER_ENTRIES,
  ['Minus', '-'],
  ['Equal', '='],
  ['BracketLeft', '['],
  ['BracketRight', ']'],
  ['Backslash', '\\'],
  ['Semicolon', ';'],
  ['Quote', "'"],
  ['Backquote', '`'],
  ['Comma', ','],
  ['Period', '.'],
  ['Slash', '/'],
]);

export const QWERTZ_LAYOUT: KeyLayout = new Map(
  LETTER_ENTRIES.map(([code, letter]) => [
    code,
    code === 'KeyY' ? 'z' : code === 'KeyZ' ? 'y' : letter,
  ]),
);

export const AZERTY_LAYOUT: KeyLayout = new Map([
  ...LETTER_ENTRIES.flatMap(([code, letter]) => {
    if (code === 'KeyM') return [];
    if (code === 'KeyQ') return [['KeyQ', 'a'] as const];
    if (code === 'KeyA') return [['KeyA', 'q'] as const];
    if (code === 'KeyW') return [['KeyW', 'z'] as const];
    if (code === 'KeyZ') return [['KeyZ', 'w'] as const];
    return [[code, letter] as const];
  }),
  ['Semicolon', 'm'],
]);

export function learn(
  evidence: KeyLayout,
  press: { code: string; key: string; alt: boolean },
): KeyLayout {
  if (
    press.alt || !/^[a-zA-Z]$/.test(press.key) ||
    (!LETTER_CODES.has(press.code) && !PUNCTUATION_CODES.has(press.code))
  ) {
    return evidence;
  }

  const letter = press.key.toLowerCase();
  if (evidence.get(press.code) === letter) return evidence;

  const result = new Map(evidence);
  for (const [code, knownLetter] of result) {
    if (knownLetter === letter) result.delete(code);
  }
  result.set(press.code, letter);
  return result;
}

export function certain(evidence: KeyLayout): boolean {
  const candidates = [US_LAYOUT, QWERTZ_LAYOUT, AZERTY_LAYOUT];
  return candidates.filter((candidate) =>
    Array.from(evidence).every(([code, letter]) => candidate.get(code) === letter),
  ).length <= 1;
}

export function resolveLayout(evidence: KeyLayout): KeyLayout {
  const candidates = [US_LAYOUT, QWERTZ_LAYOUT, AZERTY_LAYOUT];
  const match = candidates.find((candidate) =>
    Array.from(evidence).every(([code, letter]) => candidate.get(code) === letter),
  );
  if (match) return match;

  const result = new Map(US_LAYOUT);
  for (const [code, letter] of evidence) {
    for (const [otherCode, knownLetter] of result) {
      if (otherCode !== code && knownLetter === letter) result.delete(otherCode);
    }
    result.set(code, letter);
  }
  return result;
}

export function fromLayoutMap(entries: Iterable<readonly [string, string]>): KeyLayout {
  const result = new Map<string, string>();
  for (const [code, value] of entries) {
    if (
      (LETTER_CODES.has(code) || PUNCTUATION_CODES.has(code)) &&
      [...value].length === 1
    ) {
      result.set(code, value.toLowerCase());
    }
  }
  return result;
}

export function logicalCode(code: string, layout: KeyLayout): string {
  const letter = layout.get(code);
  return letter && /^[a-z]$/.test(letter) ? `Key${letter.toUpperCase()}` : code;
}

export function physicalCode(code: string, layout: KeyLayout): string {
  if (!LETTER_CODES.has(code)) return code;

  const letter = code.slice(3).toLowerCase();
  for (const [physical, typed] of layout) {
    if (typed === letter) return physical;
  }
  return code;
}

export function typable(binding: Binding, layout: KeyLayout): boolean {
  const codes = binding.kind === 'chord'
    ? [binding.code]
    : binding.kind === 'seq'
      ? binding.codes
      : [];
  return codes.every((code) =>
    !PUNCTUATION_CODES.has(code) || layout.get(code) === US_LAYOUT.get(code),
  );
}

export function layoutName(layout: KeyLayout): 'US' | 'QWERTZ' | 'AZERTY' | 'other' {
  const holds = (expected: KeyLayout) =>
    Array.from(expected).every(([code, letter]) => layout.get(code) === letter);

  if (Array.from(LETTER_ENTRIES).every(([code, letter]) => layout.get(code) === letter)) return 'US';
  if (holds(QWERTZ_LAYOUT)) return 'QWERTZ';
  if (holds(AZERTY_LAYOUT) && layout.get('KeyM') !== 'm') return 'AZERTY';
  return 'other';
}

export function cleanEvidence(input: unknown): KeyLayout {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return new Map();
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) return new Map();

  let evidence: KeyLayout = new Map();
  for (const [code, key] of Object.entries(input)) {
    if (typeof key === 'string') evidence = learn(evidence, { code, key, alt: false });
  }
  return evidence;
}