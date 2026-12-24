import { describe, expect, it } from 'vitest';
import { dayBoard, dayOf, loadLocks, loadScores, ranked, replaceScores, saveScore, setDrill, setLock, toCsv, type ScoreRow, today } from '../src/store.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const row = (id: string, score: number, at: number): ScoreRow => ({
  id, name: id.toUpperCase(), score, hits: 1, hinted: 0, medianMs: 900, bestStreak: 1, deck: 'ide', platform: 'mac', at,
});

const noon = new Date(2026, 11, 24, 12, 0, 0).getTime();
const yesterday = new Date(2026, 11, 23, 23, 59, 0).getTime();

describe('score store', () => {
  it('starts empty and survives broken data', () => {
    expect(loadScores(memoryStorage())).toEqual([]);
    expect(loadScores(memoryStorage({ 'keybind-rush.scores.v1': '{not json' }))).toEqual([]);
    expect(loadScores(memoryStorage({ 'keybind-rush.scores.v1': '"a string"' }))).toEqual([]);
  });

  it('keeps every score: there is no cap on entries', () => {
    const storage = memoryStorage();
    for (let i = 0; i < 250; i++) saveScore(row(`p${i}`, i, noon + i), storage);
    expect(loadScores(storage)).toHaveLength(250);
  });

  it('still returns the rows when the browser refuses to store them', () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    expect(saveScore(row('a', 10, noon), storage)).toHaveLength(1);
  });

  it('stores the drill result on the matching row without changing order or other fields', () => {
    const first = { ...row('a', 10, noon), drillAsked: 5, drillBefore: 2, drillFromMemory: 1 };
    const second = row('b', 20, noon + 1);
    const storage = memoryStorage({ 'keybind-rush.scores.v1': JSON.stringify([first, second]) });

    const updated = setDrill('a', { asked: 3, before: 1, fromMemory: 2 }, storage);

    expect(updated).toEqual([{ ...first, drillAsked: 3, drillBefore: 1, drillFromMemory: 2 }, second]);
    expect(loadScores(storage)).toEqual(updated);
  });

  it('cleans drill counts and replaces the result when called again', () => {
    const storage = memoryStorage({ 'keybind-rush.scores.v1': JSON.stringify([row('a', 10, noon)]) });

    expect(setDrill('a', { asked: 3.9, before: 8.5, fromMemory: 8.5 }, storage)[0]).toMatchObject({ drillAsked: 3, drillBefore: 3, drillFromMemory: 3 });
    expect(setDrill('a', { asked: 2.9, before: -4, fromMemory: -4 }, storage)[0]).toMatchObject({ drillAsked: 2, drillBefore: 0, drillFromMemory: 0 });
    expect(setDrill('a', { asked: Number.POSITIVE_INFINITY, before: Number.NaN, fromMemory: Number.NaN }, storage)[0]).toMatchObject({ drillAsked: 0, drillBefore: 0, drillFromMemory: 0 });
    expect(setDrill('a', { asked: -1, before: Number.POSITIVE_INFINITY, fromMemory: Number.POSITIVE_INFINITY }, storage)[0]).toMatchObject({ drillAsked: 0, drillBefore: 0, drillFromMemory: 0 });
  });

  it('does not write when the score id is missing', () => {
    const rows = [row('a', 10, noon)];
    let writes = 0;
    const storage = {
      getItem: () => JSON.stringify(rows),
      setItem: () => { writes++; },
    };

    expect(setDrill('missing', { asked: 2, before: 1, fromMemory: 1 }, storage)).toEqual(rows);
    expect(writes).toBe(0);
  });

  it('returns the updated drill result when storage refuses the write', () => {
    const rows = [row('a', 10, noon)];
    const storage = {
      getItem: () => JSON.stringify(rows),
      setItem: () => { throw new Error('quota'); },
    };

    expect(setDrill('a', { asked: 2, before: 1, fromMemory: 1 }, storage)).toEqual([{ ...rows[0], drillAsked: 2, drillBefore: 1, drillFromMemory: 1 }]);
  });

  it('ranks by score, and the earlier run wins a tie', () => {
    const rows = [row('late', 500, noon + 5000), row('top', 900, noon), row('early', 500, noon + 1000)];
    expect(ranked(rows).map((r) => r.id)).toEqual(['top', 'early', 'late']);
  });

  it("puts only today's runs on today's board, by the machine's own clock", () => {
    const rows = [row('old', 999, yesterday), row('new', 100, noon)];
    expect(today(rows, noon).map((r) => r.id)).toEqual(['new']);
    expect(dayOf(noon)).toBe('2026-12-24');
    expect(dayOf(yesterday)).toBe('2026-12-23');
  });

  it('exports rows with the expected columns, local date and time, and CRLF endings', () => {
    const at = new Date(2026, 11, 24, 9, 8, 7).getTime();
    const rows = [
      { ...row('first', 42, at), name: 'Ada', hits: 7, hinted: 2, medianMs: null, bestStreak: 4, deck: 'arena' },
      { ...row('second', 3, at + 1000), name: 'Lin' },
    ];

    expect(toCsv([])).toBe('name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory\r\n');
    expect(toCsv(rows)).toBe(
      'name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory\r\n' +
      'Ada,42,7,2,,4,arena,mac,2026-12-24,09:08:07,,,\r\n' +
      'Lin,3,1,0,900,1,ide,mac,2026-12-24,09:08:08,,,\r\n',
    );
  });

  it('exports drill counts at the end and leaves an individually missing count empty', () => {
    const at = new Date(2026, 11, 24, 9, 8, 7).getTime();
    const rows = [
      { ...row('drill', 3, at), drillAsked: 3, drillBefore: 2, drillFromMemory: 0 },
      { ...row('partial', 2, at), drillAsked: 2 },
    ];

    expect(toCsv(rows)).toBe(
      'name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory\r\n' +
      'DRILL,3,1,0,900,1,ide,mac,2026-12-24,09:08:07,3,2,0\r\n' +
      'PARTIAL,2,1,0,900,1,ide,mac,2026-12-24,09:08:07,2,,\r\n',
    );
  });

  it('quotes CSV fields and prefixes formula-like names with an apostrophe', () => {
    const at = new Date(2026, 11, 24, 9, 8, 7).getTime();
    const rows = [
      { ...row('equals', 1, at), name: '=SUM(1,2)' },
      { ...row('plus', 2, at), name: '+value' },
      { ...row('minus', 3, at), name: '-value' },
      { ...row('at', 4, at), name: '@value' },
      { ...row('escaped', 5, at), name: 'A,"B\nC', deck: 'deck, "one"\ntwo' },
    ];

    expect(toCsv(rows)).toBe(
      'name,score,hits,hinted,median_ms,best_streak,deck,platform,day,time,drill_asked,drill_before,drill_from_memory\r\n' +
      "\"'=SUM(1,2)\",1,1,0,900,1,ide,mac,2026-12-24,09:08:07,,,\r\n" +
      "'+value,2,1,0,900,1,ide,mac,2026-12-24,09:08:07,,,\r\n" +
      "'-value,3,1,0,900,1,ide,mac,2026-12-24,09:08:07,,,\r\n" +
      "'@value,4,1,0,900,1,ide,mac,2026-12-24,09:08:07,,,\r\n" +
      '"A,""B\nC",5,1,0,900,1,"deck, ""one""\ntwo",mac,2026-12-24,09:08:07,,,\r\n',
    );
  });
});

describe('closing the day\'s board', () => {
  const rows = [row('morning', 300, noon - 3_600_000), row('early', 500, noon - 60_000), row('old', 999, yesterday)];

  it('ranks every run of the day while the board is open', () => {
    const board = dayBoard(rows, noon, {});
    expect(board.rows.map((r) => r.id)).toEqual(['early', 'morning']);
    expect(board).toMatchObject({ played: 2, closedAt: null });
  });

  it('ranks and boards rows the same with or without drill results', () => {
    const withDrill = rows.map((r, index) => index === 0 ? { ...r, drillAsked: 3, drillFromMemory: 2 } : r);
    expect(ranked(withDrill).map((r) => r.id)).toEqual(ranked(rows).map((r) => r.id));
    expect(dayBoard(withDrill, noon, {}).rows.map((r) => r.id)).toEqual(dayBoard(rows, noon, {}).rows.map((r) => r.id));
  });

  it('keeps the ranking fixed after closing, and still counts later runs as played', () => {
    const storage = memoryStorage();
    const locks = setLock(noon, true, storage);
    const later = [...rows, row('late', 9000, noon + 60_000)];
    const board = dayBoard(later, noon + 120_000, locks);
    expect(board.rows.map((r) => r.id)).toEqual(['early', 'morning']);
    expect(board).toMatchObject({ played: 3, closedAt: noon });
  });

  it('lets later runs in when the board is reopened', () => {
    const storage = memoryStorage();
    setLock(noon, true, storage);
    const locks = setLock(noon + 5_000, false, storage);
    expect(locks).toEqual({});
    const later = [...rows, row('late', 9000, noon + 60_000)];
    expect(dayBoard(later, noon + 120_000, locks).rows[0]?.id).toBe('late');
  });

  it('can show one deck only', () => {
    const mixed = [...rows, { ...row('arena-run', 700, noon - 30_000), deck: 'arena' }];
    expect(dayBoard(mixed, noon, {}, 'arena').rows.map((r) => r.id)).toEqual(['arena-run']);
    expect(dayBoard(mixed, noon, {}, 'ide')).toMatchObject({ played: 2 });
    expect(dayBoard(mixed, noon, {}).played).toBe(3);
  });

  it('closes only the day it was closed on', () => {
    const storage = memoryStorage();
    setLock(yesterday, true, storage);
    expect(dayBoard(rows, noon, loadLocks(storage)).closedAt).toBeNull();
    expect(dayBoard(rows, yesterday, loadLocks(storage)).closedAt).toBe(yesterday);
  });

  it('ignores broken lock data', () => {
    expect(loadLocks(memoryStorage({ 'keybind-rush.locks.v1': '[1,2]' }))).toEqual({});
    expect(loadLocks(memoryStorage({ 'keybind-rush.locks.v1': '{"2026-12-24":"noon","2026-12-23":5}' }))).toEqual({ '2026-12-23': 5 });
  });

  it('replaces the stored scores when staff delete some', () => {
    const storage = memoryStorage();
    for (const r of rows) saveScore(r, storage);
    replaceScores(loadScores(storage).filter((r) => r.id !== 'old'), storage);
    expect(loadScores(storage).map((r) => r.id)).toEqual(['morning', 'early']);
  });
});
