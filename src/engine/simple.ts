import type { Binding } from './types.ts';

export function isSimple(binding: Binding): boolean {
  switch (binding.kind) {
    case 'chord':
      return Number(binding.meta) + Number(binding.ctrl) + Number(binding.alt) + Number(binding.shift) <= 1;
    case 'double':
      return true;
    case 'seq':
      return binding.codes.length <= 2;
  }
}

export function simpleOnly<T extends { keys: Binding }>(entries: readonly T[]): T[] {
  return entries.filter(({ keys }) => isSimple(keys));
}

export function warmUpFirst<T extends { keys: Binding }>(order: readonly T[], count: number): T[] {
  if (!Number.isFinite(count) || count <= 0) return [...order];

  const warmUpCount = Math.floor(count);
  if (warmUpCount === 0) return [...order];

  const simple: T[] = [];
  const remaining: T[] = [];
  for (const entry of order) {
    if (simple.length < warmUpCount && isSimple(entry.keys)) simple.push(entry);
    else remaining.push(entry);
  }
  return [...simple, ...remaining];
}