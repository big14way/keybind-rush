// The take-home card. A player scans the QR code on the result screen and this page opens on
// their phone with the three shortcuts they were slowest on. Everything it shows comes from the
// address itself and the deck built into the page: nothing is stored and nothing is sent.

import { decodeCard } from './card-link.ts';
import { IDE_DECK } from './decks/ide.generated.ts';
import type { DeckEntry, Platform } from './engine/types.ts';
import { clear, el } from './ui/dom.ts';
import { keycaps } from './ui/labels.ts';

const root = document.getElementById('card') as HTMLElement;
const DECKS: Record<string, Record<Platform, readonly DeckEntry[]>> = { ide: IDE_DECK };
const PLATFORM_NAME: Record<Platform, string> = { mac: 'macOS', win: 'Windows / Linux' };

function caps(entry: DeckEntry, platform: Platform): HTMLElement {
  const row = el('span', { class: 'caps' });
  keycaps(entry.keys, platform).forEach((cap, index) => {
    if (index > 0) row.append(el('span', { class: 'caps-join' }, entry.keys.kind === 'double' ? 'then' : '+'));
    row.append(el('kbd', { class: 'cap', title: cap.name ?? cap.label }, cap.label, cap.name ? el('small', {}, cap.name) : null));
  });
  return row;
}

function brand(): HTMLElement {
  return el('header', { class: 'brand' }, el('span', { class: 'brand-mark' }, '⌘'), el('span', { class: 'brand-name' }, 'Keybind Rush'));
}

function render(showing?: Platform): void {
  clear(root);
  const card = decodeCard(location.hash);
  const deck = card ? DECKS[card.deck] : undefined;
  if (!card || !deck) {
    root.append(
      brand(),
      el('h1', {}, 'This card link is incomplete'),
      el('p', { class: 'c-lede' }, 'Scan the code on the result screen again, or play a round to get a new card.'),
      el('a', { class: 'c-link', href: './' }, 'Open the game'),
    );
    return;
  }

  const platform = showing ?? card.platform;
  const other: Platform = platform === 'mac' ? 'win' : 'mac';
  const list = el('ol', { class: 'c-list' });
  for (const id of card.ids) {
    // The same action exists on both keymaps under the same id; a few are missing on one side.
    const entry = deck[platform].find((candidate) => candidate.id === id);
    const fallback = deck[card.platform].find((candidate) => candidate.id === id);
    if (entry) {
      list.append(el('li', {}, el('span', { class: 'c-name' }, entry.name), el('span', { class: 'c-blurb' }, entry.blurb), caps(entry, platform)));
    } else if (fallback) {
      list.append(el('li', {}, el('span', { class: 'c-name' }, fallback.name), el('span', { class: 'c-blurb' }, `Not in this game's ${PLATFORM_NAME[platform]} list.`)));
    }
  }
  if (list.childElementCount === 0) list.append(el('li', {}, el('span', { class: 'c-blurb' }, 'These shortcuts are not in this version of the game.')));

  const switcher = el('button', { type: 'button', class: 'c-switch' }, `Show the ${PLATFORM_NAME[other]} keys`);
  switcher.addEventListener('click', () => render(other));

  root.append(
    brand(),
    el('p', { class: 'eyebrow' }, card.name ? `${card.name} · ${card.score.toLocaleString('en-US')} points` : `${card.score.toLocaleString('en-US')} points`),
    el('h1', {}, card.ids.length === 1 ? 'One to learn before you come back' : 'To learn before you come back'),
    el('p', { class: 'c-lede' }, `These were your slowest in the round. Keys shown for ${PLATFORM_NAME[platform]}.`),
    list,
    switcher,
    el('p', { class: 'c-foot' }, 'Shortcuts are the default keymap of JetBrains IDEs. This page keeps nothing about you.'),
  );
}

window.addEventListener('hashchange', () => render());
render();
