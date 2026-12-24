import type { ScoreRow } from './store.ts';

export interface DrillStats {
  /** Rounds in the rows given. */
  rounds: number;
  /** Rounds that were followed by a drill. */
  drills: number;
  /** Prompts asked again, over all drills. */
  asked: number;
  /** Of those, how many had been answered from memory in the round. */
  before: number;
  /** Of those, how many were answered from memory in the drill. */
  after: number;
}

export function drillStats(rows: readonly ScoreRow[]): DrillStats {
  const stats: DrillStats = { rounds: rows.length, drills: 0, asked: 0, before: 0, after: 0 };
  for (const row of rows) {
    if (typeof row.drillAsked !== 'number' || !Number.isFinite(row.drillAsked) || row.drillAsked < 1) continue;

    const asked = Math.floor(row.drillAsked);
    const cleanCount = (count: number | undefined) => {
      if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return 0;
      return Math.min(Math.floor(count), asked);
    };
    stats.drills++;
    stats.asked += asked;
    stats.before += cleanCount(row.drillBefore);
    stats.after += cleanCount(row.drillFromMemory);
  }
  return stats;
}

export function drillLine(stats: DrillStats): string {
  if (stats.drills === 0) return 'No drill played yet.';

  const rounds = stats.rounds === 1 ? 'round' : 'rounds';
  const prompts = stats.asked === 1 ? 'prompt' : 'prompts';
  const were = stats.after === 1 ? 'was' : 'were';
  return `${stats.drills} of ${stats.rounds} ${rounds} went on to the drill. Of the ${stats.asked} ${prompts} asked again, ${stats.before} had been answered from memory in the round and ${stats.after} ${were} in the drill.`;
}