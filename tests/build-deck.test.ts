import { describe, expect, it } from 'vitest';
import { buildIdeDeck, type CuratedAction, type DeliveryTable } from '../tools/build-deck.ts';
import { parseKeymap } from '../tools/keymap.ts';

type ActionShortcuts = [string, string[]][];

function keymap(actions: ActionShortcuts): string {
  return `<keymap>${actions.map(([id, shortcuts]) =>
    `<action id="${id}">${shortcuts.map((shortcut) =>
      `<keyboard-shortcut first-keystroke="${shortcut}"/>`,
    ).join('')}</action>`,
  ).join('')}</keymap>`;
}

function action(id: string): CuratedAction {
  return { id, tier: 1, group: 'Test', effect: 'popup', blurb: '' };
}

function build(
  defaults: ActionShortcuts,
  ids: string[],
  options: {
    mac?: ActionShortcuts;
    macDelivery?: DeliveryTable;
    winDelivery?: DeliveryTable[];
  } = {},
) {
  return buildIdeDeck({
    curated: ids.map(action),
    defaults: parseKeymap(keymap(defaults)),
    mac: parseKeymap(keymap(options.mac ?? [])),
    names: new Map(ids.map((id) => [id, id])),
    macDelivery: options.macDelivery ?? { platform: 'mac', results: {} },
    ...(options.winDelivery === undefined ? {} : { winDelivery: options.winDelivery }),
  });
}

function table(results: Record<string, 'delivered' | 'taken'>, browser?: string): DeliveryTable {
  return {
    platform: 'win',
    results,
    ...(browser === undefined ? {} : { browser }),
  };
}

function entry(result: ReturnType<typeof build>, id: string, platform: 'mac' | 'win' = 'win') {
  return result.entries[platform].find((candidate) => candidate.id === id);
}

function excluded(result: ReturnType<typeof build>, id: string, platform: 'mac' | 'win' = 'win') {
  return result.excluded.find((candidate) => candidate.id === id && candidate.platform === platform);
}

const noWindowsTables: { label: string; winDelivery?: DeliveryTable[] }[] = [
  { label: 'missing' },
  { label: 'empty', winDelivery: [] },
];

describe('buildIdeDeck Windows delivery measurements', () => {
  it.each(noWindowsTables)('keeps existing Windows behavior when the table list is $label', ({ winDelivery }) => {
    const result = build([['plain', ['control A']], ['reserved', ['control W']]], ['plain', 'reserved'], {
      winDelivery,
    });

    expect(entry(result, 'plain')?.reach).toBe('tab');
    expect(entry(result, 'reserved')?.reach).toBe('app');
    expect(result.excluded.filter(({ platform }) => platform === 'win')).toEqual([]);
  });

  it('lets systemBlock reject a Windows shortcut before considering measurements', () => {
    const result = build([['blocked', ['alt F4']]], ['blocked'], {
      winDelivery: [table({ 'alt F4': 'delivered' })],
    });

    expect(entry(result, 'blocked')).toBeUndefined();
    expect(excluded(result, 'blocked')?.reason).toBe('Windows closes the window');
  });

  it('marks a shortcut as tab-reachable when all tables that list it say delivered', () => {
    const result = build([['measured', ['control shift A']], ['reserved', ['control W']]], ['measured', 'reserved'], {
      winDelivery: [
        table({ 'control shift a': 'delivered', 'control W': 'delivered' }),
        table({ 'control shift a': 'delivered', 'control W': 'delivered' }),
      ],
    });

    expect(entry(result, 'measured')?.reach).toBe('tab');
    // Reserved by the browser: measured as delivered only because the browser had no use for it then.
    expect(entry(result, 'reserved')?.reach).toBe('app');
  });

  it('keeps a measured-taken reserved shortcut app-reachable', () => {
    const result = build([['reserved', ['control W']]], ['reserved'], {
      winDelivery: [table({ 'control W': 'taken' }, 'Google Chrome, plain tab, not fullscreen')],
    });

    expect(entry(result, 'reserved')?.reach).toBe('app');
  });

  it('keeps an unmeasured reserved shortcut app-reachable when tables exist', () => {
    const result = build([['reserved', ['control W']]], ['reserved'], {
      winDelivery: [table({ 'control A': 'delivered' })],
    });

    expect(entry(result, 'reserved')?.reach).toBe('app');
  });

  it.each([
    {
      tables: [table({ 'control A': 'taken' }, 'Google Chrome, plain tab, not fullscreen')],
      reason: 'measured: Google Chrome on Windows acted on it and the page got nothing',
    },
    {
      tables: [
        table({ 'control A': 'taken' }, 'Chrome Stable, plain tab'),
        table({ 'control A': 'taken' }, 'Mozilla Firefox, plain tab'),
      ],
      reason: 'measured: Chrome Stable and Mozilla Firefox on Windows acted on it and the page got nothing',
    },
    {
      tables: [table({ 'control A': 'taken' })],
      reason: 'measured: the browser on Windows acted on it and the page got nothing',
    },
  ])('excludes a non-reserved shortcut taken by Windows or a browser', ({ tables, reason }) => {
    const result = build([['taken', ['control A']]], ['taken'], { winDelivery: tables });

    expect(entry(result, 'taken')).toBeUndefined();
    expect(excluded(result, 'taken')?.reason).toBe(reason);
  });

  it('does not treat a mixed delivered-and-taken measurement as tab-reachable', () => {
    const result = build([['mixed', ['control A']]], ['mixed'], {
      winDelivery: [
        table({ 'control A': 'delivered' }, 'Google Chrome, plain tab'),
        table({ 'control A': 'taken' }, 'Mozilla Firefox, plain tab'),
      ],
    });

    expect(entry(result, 'mixed')).toBeUndefined();
    expect(excluded(result, 'mixed')?.reason).toBe(
      'measured: Mozilla Firefox on Windows acted on it and the page got nothing',
    );
  });

  it('normalizes Windows measurement keys before matching them', () => {
    const result = build([['normalized', ['ctrl shift A']]], ['normalized'], {
      winDelivery: [table({ 'control shift a': 'delivered' })],
    });

    expect(entry(result, 'normalized')?.reach).toBe('tab');
  });

  it('reports an unmeasured non-reserved Windows shortcut', () => {
    const result = build([['unmeasured', ['control A']]], ['unmeasured'], { winDelivery: [table({})] });

    expect(excluded(result, 'unmeasured')?.reason).toBe('not measured yet on Windows');
  });

  it('does not let Windows and macOS delivery tables affect the other platform', () => {
    const result = build([['separate', ['control A']]], ['separate'], {
      mac: [['separate', ['control B']]],
      winDelivery: [table({ 'control A': 'delivered', 'control B': 'taken' })],
      macDelivery: { platform: 'mac', results: { 'control A': 'browser', 'control B': 'delivered' } },
    });

    expect(entry(result, 'separate', 'win')?.reach).toBe('tab');
    expect(entry(result, 'separate', 'mac')?.reach).toBe('tab');
  });

  it('requires the first shortcut to be usable on Windows but keeps the macOS action', () => {
    const result = build([['primary', ['control A', 'control B']]], ['primary'], {
      macDelivery: { platform: 'mac', results: { 'meta A': 'delivered', 'meta B': 'delivered' } },
      winDelivery: [table({ 'control A': 'taken', 'control B': 'delivered' }, 'Google Chrome, plain tab')],
    });

    expect(entry(result, 'primary', 'win')).toBeUndefined();
    expect(excluded(result, 'primary', 'win')?.shortcut).toBe('ctrl A');
    expect(entry(result, 'primary', 'mac')?.keys).toMatchObject({ kind: 'chord', code: 'KeyA', meta: true });
  });

  it('drops taken alternatives while keeping the usable action', () => {
    const result = build([['alternatives', ['control A', 'control B', 'control C']]], ['alternatives'], {
      winDelivery: [table({ 'control A': 'delivered', 'control B': 'taken', 'control C': 'delivered' })],
    });

    expect(entry(result, 'alternatives')?.also).toEqual([
      { kind: 'chord', code: 'KeyC', meta: false, ctrl: true, alt: false, shift: false },
    ]);
  });
});