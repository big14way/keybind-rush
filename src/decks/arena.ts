// The Arena deck, for a fan event. A made-up kit of eight abilities on the keys games usually
// use, and combos of two to four abilities to press in order. Every name here is our own:
// nothing is taken from any existing game.

import type { DeckEntry, Tier } from '../engine/types.ts';

export interface Ability {
  /** KeyboardEvent.code of the key the ability sits on. */
  code: string;
  /** The letter printed on that key. */
  key: string;
  name: string;
  blurb: string;
}

export const ARENA_KIT: readonly Ability[] = [
  { code: 'KeyQ', key: 'Q', name: 'Cinder Bolt', blurb: 'A fast fire bolt' },
  { code: 'KeyW', key: 'W', name: 'Slate Guard', blurb: 'A short stone shield' },
  { code: 'KeyE', key: 'E', name: 'Wind Hop', blurb: 'A quick hop forward' },
  { code: 'KeyR', key: 'R', name: 'Anvil Drop', blurb: 'The big hit' },
  { code: 'KeyD', key: 'D', name: 'Rope Hook', blurb: 'Pull yourself in' },
  { code: 'KeyF', key: 'F', name: 'Patch Up', blurb: 'A small heal' },
  { code: 'Digit1', key: '1', name: 'Quick Tonic', blurb: 'A burst of speed' },
  { code: 'Space', key: 'Space', name: 'Side Roll', blurb: 'Roll out of the way' },
];

/** Combo title, then the abilities by the letter on their key. */
const COMBOS: readonly [title: string, keys: string][] = [
  // Two abilities
  ['Poke', 'E Q'],
  ['Trade', 'W Q'],
  ['Step back', 'Q Space'],
  ['Top up', 'Space F'],
  ['Close in', 'D E'],
  ['Brace', '1 W'],
  ['Finisher', 'Q R'],
  ['Drop in', 'E R'],
  ['Hook shot', 'D Q'],
  ['Safe heal', 'W F'],
  ['Warm up', '1 E'],
  ['Roll and hook', 'Space D'],
  // Three abilities
  ['Dive', 'D E Q'],
  ['All in', 'E Q R'],
  ['Bait', 'W Space Q'],
  ['Reset', 'Space F 1'],
  ['Chase', '1 E D'],
  ['Punish', 'Space Q R'],
  ['Peel', 'D W F'],
  ['Burst', 'Q E R'],
  ['Turn around', 'F W Q'],
  ['Escape', 'W E Space'],
  // Four abilities
  ['Full dive', '1 D E R'],
  ['Full burst', 'E Q R Space'],
  ['Outplay', 'Space W Q R'],
  ['Long chase', '1 E D Q'],
  ['Last stand', 'F W Q R'],
  ['Hit and run', 'D Q E Space'],
  ['Second wind', 'Space F 1 E'],
  ['Clean up', 'D R Q Space'],
];

const byKey = new Map(ARENA_KIT.map((ability) => [ability.key, ability]));

function ability(key: string): Ability {
  const found = byKey.get(key);
  if (!found) throw new Error(`The Arena kit has no ability on "${key}"`);
  return found;
}

export const ARENA_ENTRIES: readonly DeckEntry[] = COMBOS.map(([title, keys]) => {
  const abilities = keys.split(' ').map(ability);
  return {
    id: `arena.${title.toLowerCase().replaceAll(' ', '-')}`,
    name: title,
    blurb: abilities.map((a) => a.name).join(' → '),
    group: `${abilities.length} abilities`,
    tier: (abilities.length - 1) as Tier,
    effect: 'combo',
    keys: { kind: 'seq', codes: abilities.map((a) => a.code) },
    also: [],
    reach: 'tab',
  };
});
