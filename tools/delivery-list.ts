// Lists every single-press keyboard shortcut that the deck's actions have on one platform, with the
// KeyboardEvent.code and modifiers a page should see for it. The key-delivery measurement
// (tools/delivery/measure.py) presses each one. Run: node tools/delivery-list.ts win --out list.json

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Platform } from '../src/engine/types.ts';
import { keystrokeToChord, parseKeymap, shortcutsFor, type Keystroke } from './keymap.ts';

export interface ListedKeystroke {
  keystroke: Keystroke;
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

export function listKeystrokes(
  platform: Platform,
  actionIds: string[],
  defaultsXml: string,
  macXml: string,
): ListedKeystroke[] {
  const defaults = parseKeymap(defaultsXml);
  const mac = parseKeymap(macXml);
  const listed = new Map<Keystroke, ListedKeystroke>();
  for (const id of actionIds) {
    for (const shortcut of shortcutsFor(id, platform, defaults, mac)) {
      // Two-step shortcuts and double taps are not single presses; the game does not ask for the former.
      if (shortcut.second || shortcut.gesture) continue;
      const chord = keystrokeToChord(shortcut.first);
      if (!chord || listed.has(shortcut.first)) continue;
      listed.set(shortcut.first, {
        keystroke: shortcut.first,
        code: chord.code,
        ctrl: chord.ctrl,
        alt: chord.alt,
        shift: chord.shift,
        meta: chord.meta,
      });
    }
  }
  return [...listed.values()].sort((a, b) => a.keystroke.localeCompare(b.keystroke));
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const root = resolve(import.meta.dirname, '..');
  const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
  const platform = process.argv[2];
  if (platform !== 'mac' && platform !== 'win') {
    console.error('Usage: node tools/delivery-list.ts <mac|win> [--out file]');
    process.exit(1);
  }
  const actions = (JSON.parse(read('deck/ide.actions.json')) as { actions: { id: string }[] }).actions;
  const list = listKeystrokes(
    platform,
    actions.map((action) => action.id),
    read('vendor/jetbrains-keymaps/$default.xml'),
    read('vendor/jetbrains-keymaps/Mac OS X 10.5+.xml'),
  );
  const json = `${JSON.stringify({ platform, keystrokes: list }, null, 2)}\n`;
  const out = process.argv.indexOf('--out');
  const target = out > 0 ? process.argv[out + 1] : undefined;
  if (target) {
    writeFileSync(resolve(target), json);
    console.log(`${list.length} keystrokes written to ${target}`);
  } else {
    process.stdout.write(json);
  }
}
