import type { Platform } from './engine/types.ts';

export interface ScoreRow {
  id: string;
  name: string;
  score: number;
  hits: number;
  hinted: number;
  medianMs: number | null;
  bestStreak: number;
  deck: string;
  platform: Platform;
  /** Milliseconds since the epoch. */
  at: number;
}

const KEY = 'keybind-rush.scores.v1';

/** Local calendar day, so "today" on the board matches the booth's own clock. */
export function dayOf(at: number): string {
  const date = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function loadScores(storage: Pick<Storage, 'getItem'> = localStorage): ScoreRow[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as ScoreRow[]) : [];
  } catch {
    return [];
  }
}

export function saveScore(row: ScoreRow, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): ScoreRow[] {
  const rows = [...loadScores(storage), row];
  try {
    storage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // Storage full or blocked: the round still ends normally, the score is just not kept.
  }
  return rows;
}

/** Best first; an earlier score wins a tie. */
export function ranked(rows: readonly ScoreRow[]): ScoreRow[] {
  return [...rows].sort((a, b) => b.score - a.score || a.at - b.at);
}

export function today(rows: readonly ScoreRow[], now: number): ScoreRow[] {
  const day = dayOf(now);
  return rows.filter((row) => dayOf(row.at) === day);
}
