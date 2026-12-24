import { describe, expect, it } from 'vitest';
import { createRng } from '../src/engine/rng.ts';
import { sameBinding } from '../src/engine/input.ts';
import type { Binding, Chord, DeckEntry, Sequence } from '../src/engine/types.ts';
import { pickChoices } from '../src/choices.ts';

const chord = (code: string, modifiers: Partial<Omit<Chord, 'kind' | 'code'>> = {}): Chord => ({
  kind: 'chord', code, meta: false, ctrl: false, alt: false, shift: false, ...modifiers,
});

const entry = (id: string, keys: Binding, also: Binding[] = []): DeckEntry => ({
  id, name: id, blurb: '', group: 'Test', tier: 1, effect: 'popup', keys, also, reach: 'tab',
});

const largeDeck = (): DeckEntry[] => [
  entry('target', chord('KeyA', { meta: true })),
  ...Array.from({ length: 12 }, (_, index) => entry(
    `choice-${index}`,
    chord(`Key${String.fromCharCode(66 + index)}`, { ctrl: index % 2 === 0 }),
  )),
];

const matchingCount = (choices: Binding[], binding: Binding): number =>
  choices.filter((choice) => sameBinding(choice, binding)).length;

describe('pickChoices', () => {
  it('includes the right answer exactly once in four choices from a large deck', () => {
    const [target] = largeDeck();
    expect(target).toBeDefined();
    const choices = pickChoices(target!, largeDeck(), createRng(7));

    expect(choices).toHaveLength(4);
    expect(matchingCount(choices, target!.keys)).toBe(1);
  });

  it('never offers duplicate bindings, including when the entry itself is in entries', () => {
    const [target, ...others] = largeDeck();
    const choices = pickChoices(target!, [target!, ...others, target!], createRng(12));

    expect(choices).toHaveLength(4);
    expect(choices.every((choice, index) =>
      choices.slice(index + 1).every((other) => !sameBinding(choice, other)),
    )).toBe(true);
    expect(matchingCount(choices, target!.keys)).toBe(1);
  });

  it('excludes bindings that are already accepted as alternatives', () => {
    const alternative = chord('KeyZ', { meta: true });
    const target = entry('target', chord('KeyA', { meta: true }), [alternative]);
    const choices = pickChoices(target, [target, entry('alternative', alternative), ...largeDeck().slice(1)], createRng(3));

    expect(matchingCount(choices, alternative)).toBe(0);
  });

  it('never offers sequence bindings as distractors', () => {
    const target = entry('target', chord('KeyA'));
    const sequence: Sequence = { kind: 'seq', codes: ['KeyQ', 'KeyW'] };
    const choices = pickChoices(target, [target, entry('sequence', sequence), ...largeDeck().slice(1)], createRng(4));

    expect(choices.every((choice) => choice.kind !== 'seq')).toBe(true);
  });

  it('favors similar candidates across seeds', () => {
    const target = entry('target', chord('KeyA', { meta: true }));
    const similar = [
      chord('KeyA', { ctrl: true }),
      chord('KeyA', { alt: true }),
      chord('KeyA', { shift: true }),
    ];
    const unrelated = Array.from({ length: 10 }, (_, index) => chord(`Key${String.fromCharCode(66 + index)}`));
    const deck = [target, ...similar.map((binding, index) => entry(`similar-${index}`, binding)),
      ...unrelated.map((binding, index) => entry(`unrelated-${index}`, binding))];
    const seenSimilar = new Set<number>();

    for (let seed = 1; seed <= 24; seed++) {
      const choices = pickChoices(target, deck, createRng(seed));
      similar.forEach((binding, index) => {
        if (choices.some((choice) => sameBinding(choice, binding))) seenSimilar.add(index);
      });
    }

    expect(seenSimilar).toEqual(new Set([0, 1, 2]));
  });

  it('repeats results for a seed and changes the order for another seed', () => {
    const deck = largeDeck();
    const target = deck[0]!;
    const first = pickChoices(target, deck, createRng(8));

    expect(pickChoices(target, deck, createRng(8))).toEqual(first);
    expect(pickChoices(target, deck, createRng(9))).not.toEqual(first);
  });

  it('returns fewer choices when the deck has too few distractors', () => {
    const target = entry('target', chord('KeyA'));
    const other = entry('other', chord('KeyB'));

    expect(pickChoices(target, [target, other], createRng(5))).toHaveLength(2);
  });

  it('returns only the answer for a sequence entry', () => {
    const sequence: Sequence = { kind: 'seq', codes: ['KeyQ', 'KeyW'] };
    const target = entry('target', sequence);

    expect(pickChoices(target, [target, ...largeDeck()], createRng(6))).toEqual([sequence]);
  });

  it('does not mutate the entry or candidate arrays', () => {
    const alternative = chord('KeyZ', { meta: true });
    const target = entry('target', chord('KeyA', { meta: true }), [alternative]);
    const sequence: Sequence = { kind: 'seq', codes: ['KeyQ', 'KeyW'] };
    const deck = [target, entry('sequence', sequence), ...largeDeck().slice(1)];
    const before = structuredClone(deck);

    pickChoices(target, deck, createRng(11));

    expect(deck).toEqual(before);
    expect(target.also).toEqual([alternative]);
    expect(sequence.codes).toEqual(['KeyQ', 'KeyW']);
  });
});