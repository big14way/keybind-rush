// Writes src/decks/ide.generated.ts. Run with `pnpm deck`; `pnpm deck --check` fails if the
// committed file is out of date.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildIdeDeck, renderDeckModule, type CuratedAction, type DeliveryTable } from './build-deck.ts';
import { parseActionNames, parseKeymap } from './keymap.ts';

const root = resolve(import.meta.dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

export const DECK_SOURCE = {
  repository: 'JetBrains/intellij-community',
  commit: 'b2c8cba8d450',
  licence: 'Apache-2.0',
  files: 'platform/platform-resources/src/keymaps/$default.xml, Mac OS X 10.5+.xml',
};

export function generate(): string {
  const curated = (JSON.parse(read('deck/ide.actions.json')) as { actions: CuratedAction[] }).actions;
  const deck = buildIdeDeck({
    curated,
    defaults: parseKeymap(read('vendor/jetbrains-keymaps/$default.xml')),
    mac: parseKeymap(read('vendor/jetbrains-keymaps/Mac OS X 10.5+.xml')),
    names: parseActionNames(read('vendor/jetbrains-keymaps/ActionsBundle.properties')),
    macDelivery: JSON.parse(read('data/delivery/macos-chromium.json')) as DeliveryTable,
  });
  return renderDeckModule(deck, DECK_SOURCE);
}

const target = resolve(root, 'src/decks/ide.generated.ts');

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const output = generate();
  if (process.argv.includes('--check')) {
    const current = readFileSync(target, 'utf8');
    if (current !== output) {
      console.error('src/decks/ide.generated.ts is out of date. Run `pnpm deck`.');
      process.exit(1);
    }
    console.log('Deck is up to date.');
  } else {
    writeFileSync(target, output);
    console.log(`Wrote ${target}`);
  }
}
