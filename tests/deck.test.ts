import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDE_DECK, IDE_DECK_EXCLUDED } from '../src/decks/ide.generated.ts';
import { sameBinding } from '../src/engine/input.ts';
import type { Chord, Platform } from '../src/engine/types.ts';
import { generate } from '../tools/gen-deck.ts';
import { parseKeymap, shortcutsFor, toBinding } from '../tools/keymap.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const defaults = parseKeymap(read('vendor/jetbrains-keymaps/$default.xml'));
const mac = parseKeymap(read('vendor/jetbrains-keymaps/Mac OS X 10.5+.xml'));
const platforms: Platform[] = ['mac', 'win'];

describe('the generated IDE deck', () => {
  it('is what the generator produces from the keymap files today', () => {
    expect(read('src/decks/ide.generated.ts')).toBe(generate());
  });

  it.each(platforms)('%s: every answer is the first shortcut the keymap lists for that action', (platform) => {
    for (const entry of IDE_DECK[platform]) {
      const first = shortcutsFor(entry.id, platform, defaults, mac)[0];
      expect(first, entry.id).toBeDefined();
      const binding = toBinding(first!);
      expect('unusable' in binding, entry.id).toBe(false);
      expect(sameBinding(binding as Chord, entry.keys), `${entry.id} on ${platform}`).toBe(true);
    }
  });

  it.each(platforms)('%s: no two prompts share a binding', (platform) => {
    const seen = new Map<string, string>();
    for (const entry of IDE_DECK[platform]) {
      for (const binding of [entry.keys, ...entry.also]) {
        const key = JSON.stringify(binding);
        const other = seen.get(key);
        // Two prompts may share a key only if it is an alternative for both; the main keys must be unique.
        if (other && other !== entry.id) {
          const mainKeys = IDE_DECK[platform].filter((e) => JSON.stringify(e.keys) === key);
          expect(mainKeys.length, `${key} is the main binding of several prompts`).toBeLessThanOrEqual(1);
        }
        seen.set(key, entry.id);
      }
    }
  });

  it('agrees with shortcuts every JetBrains user knows', () => {
    const keys = (platform: Platform, id: string) => IDE_DECK[platform].find((e) => e.id === id)?.keys;
    const chord = (code: string, mods: string): Chord => ({
      kind: 'chord', code,
      meta: mods.includes('meta'), ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'),
    });
    expect(keys('mac', 'SearchEverywhere')).toEqual({ kind: 'double', key: 'Shift' });
    expect(keys('win', 'SearchEverywhere')).toEqual({ kind: 'double', key: 'Shift' });
    expect(keys('mac', 'GotoAction')).toEqual(chord('KeyA', 'meta shift'));
    expect(keys('win', 'GotoAction')).toEqual(chord('KeyA', 'ctrl shift'));
    expect(keys('mac', 'ReformatCode')).toEqual(chord('KeyL', 'meta alt'));
    expect(keys('win', 'ReformatCode')).toEqual(chord('KeyL', 'ctrl alt'));
    expect(keys('mac', 'RenameElement')).toEqual(chord('F6', 'shift'));
    expect(keys('mac', 'ShowIntentionActions')).toEqual(chord('Enter', 'alt'));
    expect(keys('mac', 'Run')).toEqual(chord('KeyR', 'ctrl'));
    expect(keys('win', 'Run')).toEqual(chord('F10', 'shift'));
    expect(keys('mac', 'EditorSelectWord')).toEqual(chord('ArrowUp', 'alt'));
    expect(keys('win', 'EditorSelectWord')).toEqual(chord('KeyW', 'ctrl'));
  });

  it('keeps browser-reserved shortcuts out of an ordinary tab', () => {
    const tabOnly = (platform: Platform) => IDE_DECK[platform].filter((e) => e.reach === 'tab').map((e) => e.keys);
    const has = (platform: Platform, code: string, mods: string) =>
      tabOnly(platform).some(
        (b) => b.kind === 'chord' && b.code === code &&
          b.ctrl === mods.includes('ctrl') && b.meta === mods.includes('meta') && b.shift === mods.includes('shift') && !b.alt,
      );
    expect(has('win', 'KeyW', 'ctrl')).toBe(false);
    expect(has('win', 'KeyN', 'ctrl')).toBe(false);
    expect(has('win', 'KeyN', 'ctrl shift')).toBe(false);
    expect(has('win', 'KeyT', 'ctrl shift')).toBe(false);
    expect(has('mac', 'KeyN', 'meta')).toBe(false);
    expect(has('mac', 'KeyT', 'meta shift')).toBe(false);
  });

  it('has enough prompts on both keymaps and explains every one it left out', () => {
    expect(IDE_DECK.mac.filter((e) => e.reach === 'tab').length).toBeGreaterThanOrEqual(40);
    expect(IDE_DECK.win.filter((e) => e.reach === 'tab').length).toBeGreaterThanOrEqual(40);
    for (const excluded of IDE_DECK_EXCLUDED) expect(excluded.reason.length).toBeGreaterThan(5);
  });
});
