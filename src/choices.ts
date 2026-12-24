import { sameBinding } from './engine/input.ts';
import { shuffle } from './engine/rng.ts';
import type { Binding, Chord, DeckEntry } from './engine/types.ts';

function modifierCount(binding: Chord): number {
  return Number(binding.meta) + Number(binding.ctrl) + Number(binding.alt) + Number(binding.shift);
}

function similarityScore(candidate: Binding, answer: Binding): number {
  if (candidate.kind === 'chord' && answer.kind === 'chord') {
    let score = candidate.code === answer.code ? 2 : 0;
    if (
      candidate.meta === answer.meta &&
      candidate.ctrl === answer.ctrl &&
      candidate.alt === answer.alt &&
      candidate.shift === answer.shift
    ) score++;
    if (modifierCount(candidate) === modifierCount(answer)) score++;
    return score;
  }
  if (candidate.kind === 'double' && answer.kind === 'double') return 2;
  return 0;
}

export function pickChoices(
  entry: DeckEntry,
  entries: readonly DeckEntry[],
  random: () => number,
  count = 4,
): Binding[] {
  if (entry.keys.kind === 'seq') return [entry.keys];

  const distractorCount = Math.max(0, Math.floor(count) - 1);
  if (distractorCount === 0) return [entry.keys];

  const excluded = [entry.keys, ...entry.also];
  const candidates: Binding[] = [];
  for (const other of entries) {
    const candidate = other.keys;
    if (candidate.kind === 'seq') continue;
    if (excluded.some((binding) => sameBinding(binding, candidate))) continue;
    if (candidates.some((binding) => sameBinding(binding, candidate))) continue;
    candidates.push(candidate);
  }

  const ranked = shuffle(candidates, random).sort(
    (a, b) => similarityScore(b, entry.keys) - similarityScore(a, entry.keys),
  );
  const shortlist = ranked.slice(0, distractorCount * 2);
  const distractors = shuffle(shortlist, random).slice(0, distractorCount);
  return shuffle([entry.keys, ...distractors], random);
}