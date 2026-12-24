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
  /** The drill after the round: how many of the player's slowest prompts were asked again. Absent if no drill was played. */
  drillAsked?: number;
  /** Of the prompts asked again in the drill, how many the player had answered from memory in the round itself. */
  drillBefore?: number;
  /** How many of those the player answered from memory (before the hint) in the drill. */
  drillFromMemory?: number;
}

const KEY = 'keybind-rush.scores.v1';

/** Local calendar day, so "today" on the board matches the booth's own clock. */
export function dayOf(at: number): string {
  const date = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toCsv(rows: readonly ScoreRow[]): string {
  const header = 'name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory';
  const csvField = (value: string | number): string => {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines = rows.map((row) => {
    const date = new Date(row.at);
    const pad = (n: number) => String(n).padStart(2, '0');
    const name = /^[=+\-@]/.test(row.name) ? `'${row.name}` : row.name;
    return [
      name,
      row.score,
      row.hits,
      row.hinted,
      row.medianMs ?? '',
      row.bestStreak,
      row.deck,
      row.platform,
      dayOf(row.at),
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
      row.drillAsked ?? '',
      row.drillBefore ?? '',
      row.drillFromMemory ?? '',
    ].map(csvField).join(',');
  });
  return [header, ...lines].join('\r\n') + '\r\n';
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

/** Writes a drill's result onto a saved score. Returns the stored rows. */
export function setDrill(
  id: string,
  drill: { asked: number; before: number; fromMemory: number },
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): ScoreRow[] {
  const rows = loadScores(storage);
  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) return rows;

  const cleanCount = (count: number) => Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  const drillAsked = cleanCount(drill.asked);
  const drillBefore = Math.min(cleanCount(drill.before), drillAsked);
  const drillFromMemory = Math.min(cleanCount(drill.fromMemory), drillAsked);
  const updatedRows = rows.map((row, rowIndex) => rowIndex === index
    ? { ...row, drillAsked, drillBefore, drillFromMemory }
    : row);
  try {
    storage.setItem(KEY, JSON.stringify(updatedRows));
  } catch {
    // Storage full or blocked: the drill still ends normally, the result is just not kept.
  }
  return updatedRows;
}

/** Best first; an earlier score wins a tie. */
export function ranked(rows: readonly ScoreRow[]): ScoreRow[] {
  return [...rows].sort((a, b) => b.score - a.score || a.at - b.at);
}

export function today(rows: readonly ScoreRow[], now: number): ScoreRow[] {
  const day = dayOf(now);
  return rows.filter((row) => dayOf(row.at) === day);
}

/** Replaces the stored scores. Returns what is kept. */
export function replaceScores(rows: readonly ScoreRow[], storage: Pick<Storage, 'setItem'> = localStorage): ScoreRow[] {
  try {
    storage.setItem(KEY, JSON.stringify(rows));
  } catch {
    // Storage blocked: nothing to do, the caller still gets the rows.
  }
  return [...rows];
}

// Closing a day's board ------------------------------------------------------------------------
// Staff can close the board, for example before a prize is handed out. Runs after that moment are
// still saved and counted, but the day's ranking no longer changes.

const LOCKS_KEY = 'keybind-rush.locks.v1';

/** Day (as dayOf writes it) to the moment its board was closed. */
export type Locks = Record<string, number>;

export function loadLocks(storage: Pick<Storage, 'getItem'> = localStorage): Locks {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LOCKS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, at]) => typeof at === 'number' && Number.isFinite(at))) as Locks;
  } catch {
    return {};
  }
}

/** Closes the board of the day that `at` falls on, or reopens that day when `closed` is false. */
export function setLock(
  at: number,
  closed: boolean,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): Locks {
  const locks = loadLocks(storage);
  if (closed) locks[dayOf(at)] = at;
  else delete locks[dayOf(at)];
  try {
    storage.setItem(LOCKS_KEY, JSON.stringify(locks));
  } catch {
    // Storage blocked: the caller still gets the new state.
  }
  return locks;
}

export interface DayBoard {
  /** The day's ranking, best first. */
  rows: ScoreRow[];
  /** Every run of the day, including those after the board closed. */
  played: number;
  /** When the board was closed, or null while it is open. */
  closedAt: number | null;
}

/** With `deck`, only that deck's runs: scores from different decks are not comparable. */
export function dayBoard(rows: readonly ScoreRow[], now: number, locks: Locks, deck?: string): DayBoard {
  const todays = today(rows, now).filter((row) => deck === undefined || row.deck === deck);
  const closedAt = locks[dayOf(now)] ?? null;
  return {
    rows: ranked(closedAt === null ? todays : todays.filter((row) => row.at <= closedAt)),
    played: todays.length,
    closedAt,
  };
}
