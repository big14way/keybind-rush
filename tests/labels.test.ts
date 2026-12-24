import { describe, expect, it } from 'vitest';
import { IDE_DECK } from '../src/decks/ide.generated.ts';
import type { Chord, DeckEntry } from '../src/engine/types.ts';
import { detectPlatform, playable } from '../src/platform.ts';
import { bindingText, keycaps, keyLabel } from '../src/ui/labels.ts';

const chord = (code: string, mods = ''): Chord => ({
  kind: 'chord', code,
  meta: mods.includes('meta'), ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'),
});

describe('labels', () => {
  it('writes macOS shortcuts with symbols in Apple order', () => {
    expect(bindingText(chord('KeyL', 'meta alt'), 'mac')).toBe('⌥ ⌘ L');
    expect(bindingText(chord('KeyA', 'meta shift'), 'mac')).toBe('⇧ ⌘ A');
    expect(bindingText(chord('Backspace', 'meta'), 'mac')).toBe('⌘ Delete');
    expect(bindingText(chord('Enter', 'alt'), 'mac')).toBe('⌥ Return');
  });

  it('writes Windows shortcuts with names and plus signs', () => {
    expect(bindingText(chord('KeyL', 'ctrl alt'), 'win')).toBe('Ctrl + Alt + L');
    expect(bindingText(chord('F6', 'shift'), 'win')).toBe('Shift + F6');
    expect(bindingText(chord('Slash', 'ctrl'), 'win')).toBe('Ctrl + /');
  });

  it('writes a double tap as the key twice', () => {
    expect(bindingText({ kind: 'double', key: 'Shift' }, 'mac')).toBe('Shift twice');
    expect(keycaps({ kind: 'double', key: 'Shift' }, 'win').map((c) => c.label)).toEqual(['Shift', 'Shift']);
  });

  it('writes sequence keycaps in order and joins their labels with then', () => {
    const sequence = { kind: 'seq' as const, codes: ['KeyQ', 'Digit1', 'Space'] };
    expect(keycaps(sequence, 'mac').map((cap) => [cap.code, cap.label])).toEqual([
      ['KeyQ', 'Q'], ['Digit1', '1'], ['Space', 'Space'],
    ]);
    expect(bindingText(sequence, 'win')).toBe('Q then 1 then Space');
  });

  it('ties each keycap to a key on the keyboard', () => {
    expect(keycaps(chord('ArrowUp', 'alt'), 'mac').map((c) => c.code)).toEqual(['AltLeft', 'ArrowUp']);
    expect(keyLabel('Digit1', 'win')).toBe('1');
    expect(keyLabel('BracketLeft', 'mac')).toBe('[');
  });

  it('has a readable label for every key the deck uses', () => {
    for (const platform of ['mac', 'win'] as const) {
      for (const entry of IDE_DECK[platform]) {
        for (const cap of keycaps(entry.keys, platform)) {
          expect(cap.label, `${entry.id} ${cap.code}`).not.toMatch(/^(Key|Digit|Arrow|Numpad|Bracket)/);
        }
      }
    }
  });
});

describe('platform', () => {
  it('tells macOS from everything else', () => {
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac');
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('win');
    expect(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBe('win');
    expect(detectPlatform('', 'macOS')).toBe('mac');
  });

  it('drops prompts this machine cannot answer', () => {
    const base: Omit<DeckEntry, 'id' | 'keys' | 'reach'> = { name: '', blurb: '', group: '', tier: 1, effect: '', also: [] };
    const entries: DeckEntry[] = [
      { ...base, id: 'plain', keys: chord('KeyD', 'meta'), reach: 'tab' },
      { ...base, id: 'reserved', keys: chord('KeyN', 'meta'), reach: 'app' },
      { ...base, id: 'fkey', keys: chord('F6', 'shift'), reach: 'tab' },
      { ...base, id: 'nav', keys: chord('Delete', 'meta'), reach: 'tab' },
    ];
    const ids = (reach: 'tab' | 'app', functionKeys: boolean, navigationKeys: boolean) =>
      playable(entries, reach, { functionKeys, navigationKeys }).map((e) => e.id);
    expect(ids('tab', true, true)).toEqual(['plain', 'fkey', 'nav']);
    expect(ids('app', true, true)).toEqual(['plain', 'reserved', 'fkey', 'nav']);
    expect(ids('tab', false, false)).toEqual(['plain']);
  });
});
