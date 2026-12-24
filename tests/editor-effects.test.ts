import { describe, expect, it } from 'vitest';
import { IDE_DECK } from '../src/decks/ide.generated.ts';
import { BASE_LINES, baseFrame, effectFrame } from '../src/editor-effects.ts';
import type { EditorFrame, EditorLine, LineMark } from '../src/editor-effects.ts';

const BASE_CODE = [
  'function greet(player) {',
  '  const name = player.name',
  "  const msg = 'gg ' + name",
  '  console.log(msg)',
  '  player.cheer()',
  '}',
];

interface ExpectedFrameOptions {
  marks?: Array<[number, LineMark]>;
  textChanges?: Array<[number, string]>;
  breakpoints?: number[];
  caretLines?: number[];
  clearCarets?: number[];
  insertions?: Array<{ index: number; line: EditorLine }>;
  swap?: [number, number];
  popup?: EditorFrame['popup'];
  status?: string | null;
  sidebar?: boolean;
}

const expectedFrame = (options: ExpectedFrameOptions = {}): EditorFrame => {
  const lines: EditorLine[] = BASE_CODE.map((text, index) => index === 3 ? { text, caret: true } : { text });

  if (options.swap) {
    const [first, second] = options.swap;
    [lines[first], lines[second]] = [lines[second]!, lines[first]!];
  }
  for (const insertion of options.insertions ?? []) {
    lines.splice(insertion.index, 0, { ...insertion.line });
  }
  for (const [index, text] of options.textChanges ?? []) lines[index]!.text = text;
  for (const [index, mark] of options.marks ?? []) lines[index]!.mark = mark;
  for (const index of options.breakpoints ?? []) lines[index]!.breakpoint = true;
  for (const index of options.clearCarets ?? []) delete lines[index]!.caret;
  for (const index of options.caretLines ?? []) lines[index]!.caret = true;

  return {
    lines,
    popup: options.popup ?? null,
    status: options.status ?? null,
    sidebar: options.sidebar ?? false,
  };
};

const ACTION_LABEL = 'Action Name';

const effectCases: Array<{ effect: string; expected: EditorFrame }> = [
  {
    effect: 'duplicate',
    expected: expectedFrame({
      clearCarets: [3],
      caretLines: [4],
      marks: [[4, 'added']],
      insertions: [{ index: 4, line: { text: '  console.log(msg)', mark: 'added', caret: true } }],
    }),
  },
  { effect: 'delete-line', expected: expectedFrame({ marks: [[3, 'removed']] }) },
  {
    effect: 'comment',
    expected: expectedFrame({ textChanges: [[3, '  // console.log(msg)']], marks: [[3, 'changed']] }),
  },
  { effect: 'reformat', expected: expectedFrame({ marks: [[1, 'changed'], [2, 'changed'], [3, 'changed'], [4, 'changed']] }) },
  {
    effect: 'rename',
    expected: expectedFrame({
      textChanges: [[2, "  const message = 'gg ' + name"], [3, '  console.log(message)']],
      marks: [[2, 'changed'], [3, 'changed']],
    }),
  },
  {
    effect: 'move-up',
    expected: expectedFrame({ swap: [3, 4], clearCarets: [3, 4], caretLines: [3], marks: [[3, 'changed']] }),
  },
  {
    effect: 'move-down',
    expected: expectedFrame({ swap: [3, 4], clearCarets: [3, 4], caretLines: [4], marks: [[4, 'changed']] }),
  },
  { effect: 'undo', expected: expectedFrame({ marks: [[3, 'changed']], status: 'Undone' }) },
  { effect: 'select-more', expected: expectedFrame({ marks: [[1, 'selected'], [2, 'selected'], [3, 'selected'], [4, 'selected']] }) },
  { effect: 'select-less', expected: expectedFrame({ marks: [[3, 'selected']] }) },
  { effect: 'multi-caret', expected: expectedFrame({ marks: [[2, 'selected'], [3, 'selected']], caretLines: [2, 3] }) },
  {
    effect: 'complete',
    expected: expectedFrame({ popup: { title: ACTION_LABEL, items: ['log', 'warn', 'error'] } }),
  },
  { effect: 'jump', expected: expectedFrame({ marks: [[2, 'current']], clearCarets: [3], caretLines: [2] }) },
  {
    effect: 'extract',
    expected: expectedFrame({
      insertions: [{ index: 2, line: { text: "  const greeting = 'gg '", mark: 'added' } }],
      textChanges: [[3, '  const msg = greeting + name']],
      marks: [[3, 'changed']],
    }),
  },
  { effect: 'breakpoint', expected: expectedFrame({ breakpoints: [3] }) },
  { effect: 'run', expected: expectedFrame({ status: 'Running greet()' }) },
  { effect: 'debug', expected: expectedFrame({ breakpoints: [3], marks: [[3, 'current']], status: 'Paused at line 4' }) },
  {
    effect: 'step',
    expected: expectedFrame({ marks: [[4, 'current']], clearCarets: [3], caretLines: [4], status: 'Paused at line 5' }),
  },
  { effect: 'popup', expected: expectedFrame({ popup: { title: ACTION_LABEL, items: ['greet', 'player', 'name'] } }) },
  { effect: 'bulb', expected: expectedFrame({ popup: { title: ACTION_LABEL, items: ['msg: string'] } }) },
  { effect: 'terminal', expected: expectedFrame({ status: 'Terminal: $' }) },
  { effect: 'project', expected: expectedFrame({ sidebar: true }) },
];

describe('editor effects', () => {
  it('returns the exact base frame', () => {
    expect(BASE_LINES).toEqual(BASE_CODE);
    expect(baseFrame()).toEqual(expectedFrame());
  });

  it.each(effectCases)('$effect returns its exact editor frame', ({ effect, expected }) => {
    expect(effectFrame(effect, ACTION_LABEL)).toEqual(expected);
  });

  it('returns the base frame for an unknown effect', () => {
    expect(effectFrame('unknown-effect', ACTION_LABEL)).toEqual(expectedFrame());
  });

  it('returns independent frames, lines, and popup items', () => {
    const first = effectFrame('complete', 'First');
    first.lines[0]!.text = 'changed';
    first.popup!.items[0] = 'changed';
    const base = baseFrame();
    base.lines[1]!.text = 'changed';

    expect(BASE_LINES).toEqual(BASE_CODE);
    expect(effectFrame('complete', 'Second')).toEqual(expectedFrame({
      popup: { title: 'Second', items: ['log', 'warn', 'error'] },
    }));
    expect(baseFrame()).toEqual(expectedFrame());
  });

  it('has one caret per effect, except multi-caret which has two', () => {
    for (const { effect } of effectCases) {
      const carets = effectFrame(effect, ACTION_LABEL).lines.filter((line) => line.caret).length;
      expect(carets, effect).toBe(effect === 'multi-caret' ? 2 : 1);
    }
    expect(effectFrame('unknown-effect', ACTION_LABEL).lines.filter((line) => line.caret)).toHaveLength(1);
  });

  it('changes the frame for every effect used by either IDE deck', () => {
    const base = baseFrame();
    const effects = new Set([...IDE_DECK.mac, ...IDE_DECK.win].map(({ effect }) => effect));

    for (const effect of effects) {
      const frame = effectFrame(effect, ACTION_LABEL);
      expect(frame, effect).not.toEqual(base);
      expect(frame.lines.filter((line) => line.caret), effect).toHaveLength(effect === 'multi-caret' ? 2 : 1);
    }
  });
});