import type { BoothSettings } from './settings.ts';

export interface Target {
  name: string;
  score: number;
}

export type BoardLine<T> = { kind: 'player'; row: T; place: number } | { kind: 'target'; target: Target };

export function targetOf(settings: Pick<BoothSettings, 'targetName' | 'targetScore'>): Target | null {
  if (settings.targetScore <= 0) return null;
  return { name: settings.targetName || 'The house', score: settings.targetScore };
}

export function startLine(target: Target): string {
  return `Score to beat: ${target.name}, ${target.score.toLocaleString('en-US')}`;
}

export function targetLine(target: Target, score: number): string {
  if (score > target.score) {
    return `You beat ${target.name} by ${(score - target.score).toLocaleString('en-US')}.`;
  }
  if (score === target.score) return `You tied ${target.name}. One more point beats it.`;
  return `${(target.score - score).toLocaleString('en-US')} short of ${target.name}.`;
}

export function withTarget<T extends { score: number }>(rows: readonly T[], target: Target | null): BoardLine<T>[] {
  const lines: BoardLine<T>[] = [];
  let targetAdded = false;
  rows.forEach((row, index) => {
    if (target && !targetAdded && row.score <= target.score) {
      lines.push({ kind: 'target', target });
      targetAdded = true;
    }
    lines.push({ kind: 'player', row, place: index + 1 });
  });
  if (target && !targetAdded) lines.push({ kind: 'target', target });
  return lines;
}

export function beatenBy<T extends { score: number }>(rows: readonly T[], target: Target): number {
  return rows.filter((row) => row.score > target.score).length;
}