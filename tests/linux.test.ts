import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDE_DECK } from '../src/decks/ide.generated.ts';
import { isLinux, takenByLinux } from '../src/platform.ts';
import { parseKeymap, shortcutsFor } from '../tools/keymap.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const table = (mode: string) =>
  (JSON.parse(read(`data/delivery/linux-chrome-${mode}.json`)) as { results: Record<string, string> }).results;

describe('Linux', () => {
  it('is told apart from Windows, macOS and Android', () => {
    expect(isLinux('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36', 'Linux x86_64')).toBe(true);
    expect(isLinux('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36')).toBe(true);
    expect(isLinux('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36', 'Win32')).toBe(false);
    expect(isLinux('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36', 'MacIntel')).toBe(false);
    expect(isLinux('Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36', 'Linux armv81')).toBe(false);
  });

  it('leaves out exactly the prompts answered with Ctrl+Alt and a function key', () => {
    const left = IDE_DECK.win.filter(takenByLinux).map((entry) => entry.id);
    expect(left).toEqual(['ShowUsages']);
    expect(IDE_DECK.mac.filter(takenByLinux)).toEqual([]);
  });

  it('every other prompt of the Windows keymap was measured as delivered in Chrome on Linux, where the game offers it', () => {
    const defaults = parseKeymap(read('vendor/jetbrains-keymaps/$default.xml'));
    const mac = parseKeymap(read('vendor/jetbrains-keymaps/Mac OS X 10.5+.xml'));
    const tab = [table('tab')];
    const fullscreen = [table('fullscreen'), table('app'), table('game')];
    let checked = 0;
    for (const entry of IDE_DECK.win) {
      if (entry.keys.kind !== 'chord') continue;
      const first = shortcutsFor(entry.id, 'win', defaults, mac)[0]!.first;
      for (const results of entry.reach === 'tab' ? tab : fullscreen) {
        expect(results[first], `${entry.id} (${first})`).toBe(takenByLinux(entry) ? 'taken' : 'delivered');
      }
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(60);
  });
});
