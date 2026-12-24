import { describe, expect, it } from 'vitest';
import { beatenBy, startLine, targetLine, targetOf, withTarget } from '../src/target.ts';

const target = { name: 'ZED', score: 3200 };

describe('score targets', () => {
  it('creates a target only for a positive score and supplies the house fallback', () => {
    expect(targetOf({ targetName: 'ZED', targetScore: 0 })).toBeNull();
    expect(targetOf({ targetName: 'ZED', targetScore: -1 })).toBeNull();
    expect(targetOf({ targetName: 'ZED', targetScore: 3200 })).toEqual(target);
    expect(targetOf({ targetName: '', targetScore: 3200 })).toEqual({ name: 'The house', score: 3200 });
  });

  it('formats the start line with a thousands separator', () => {
    expect(startLine(target)).toBe('Score to beat: ZED, 3,200');
  });

  it('formats a result above, equal to, or below the target', () => {
    expect(targetLine(target, 4700)).toBe('You beat ZED by 1,500.');
    expect(targetLine(target, 3200)).toBe('You tied ZED. One more point beats it.');
    expect(targetLine(target, 2000)).toBe('1,200 short of ZED.');
  });

  it('places the target above every row when it is above everyone', () => {
    const rows = [{ score: 3000 }, { score: 2000 }];
    expect(withTarget(rows, target)).toEqual([
      { kind: 'target', target },
      { kind: 'player', row: rows[0], place: 1 },
      { kind: 'player', row: rows[1], place: 2 },
    ]);
  });

  it('places the target between rows and numbers only player places', () => {
    const rows = [{ score: 4000 }, { score: 2500 }, { score: 1000 }];
    expect(withTarget(rows, target)).toEqual([
      { kind: 'player', row: rows[0], place: 1 },
      { kind: 'target', target },
      { kind: 'player', row: rows[1], place: 2 },
      { kind: 'player', row: rows[2], place: 3 },
    ]);
  });

  it('places the target before a tied row because a tie has not beaten it', () => {
    const rows = [{ score: 4000 }, { score: 3200 }, { score: 2000 }];
    expect(withTarget(rows, target)).toEqual([
      { kind: 'player', row: rows[0], place: 1 },
      { kind: 'target', target },
      { kind: 'player', row: rows[1], place: 2 },
      { kind: 'player', row: rows[2], place: 3 },
    ]);
  });

  it('places the target below everyone when every row beats it', () => {
    const rows = [{ score: 5000 }, { score: 4000 }];
    expect(withTarget(rows, target)).toEqual([
      { kind: 'player', row: rows[0], place: 1 },
      { kind: 'player', row: rows[1], place: 2 },
      { kind: 'target', target },
    ]);
  });

  it('handles empty rows and a missing target', () => {
    expect(withTarget([], target)).toEqual([{ kind: 'target', target }]);
    const rows = [{ score: 4000 }, { score: 2000 }];
    expect(withTarget(rows, null)).toEqual([
      { kind: 'player', row: rows[0], place: 1 },
      { kind: 'player', row: rows[1], place: 2 },
    ]);
  });

  it('does not change the input rows', () => {
    const rows = [{ score: 4000 }, { score: 2000 }];
    const originalRows = [...rows];
    withTarget(rows, target);
    expect(rows).toEqual(originalRows);
    expect(rows[0]).toBe(originalRows[0]);
    expect(rows[1]).toBe(originalRows[1]);
  });

  it('counts only rows that beat the target, not ties', () => {
    expect(beatenBy([{ score: 4000 }, { score: 3200 }, { score: 2000 }], target)).toBe(1);
  });
});