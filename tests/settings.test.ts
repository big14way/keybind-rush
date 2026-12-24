import { describe, expect, it } from 'vitest';
import { cardPageUrl, cleanSettings, cleanUrl, DEFAULT_SETTINGS, LIMITS, loadSettings, saveSettings, withQuery } from '../src/settings.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe('booth settings', () => {
  it('gives the defaults when nothing is stored or the stored data is broken', () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStorage({ 'keybind-rush.settings.v1': '{oops' }))).toEqual(DEFAULT_SETTINGS);
    expect(cleanSettings('a string')).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.targetName).toBe('');
    expect(DEFAULT_SETTINGS.targetScore).toBe(0);
    expect(DEFAULT_SETTINGS.bannedNames).toEqual([]);
  });

  it('keeps numbers inside their limits', () => {
    expect(cleanSettings({ seconds: 5 }).seconds).toBe(10);
    expect(cleanSettings({ seconds: 9999 }).seconds).toBe(180);
    expect(cleanSettings({ seconds: 'abc' }).seconds).toBe(60);
    expect(cleanSettings({ lives: -2 }).lives).toBe(0);
    expect(cleanSettings({ lives: 3.6 }).lives).toBe(4);
  });

  it('trims and shortens text', () => {
    expect(cleanSettings({ eventName: '  Demo   Day  ' }).eventName).toBe('Demo Day');
    expect(cleanSettings({ eventName: 'x'.repeat(200) }).eventName).toHaveLength(40);
    expect(cleanSettings({ targetName: '  ZED   ' }).targetName).toBe('ZED');
    expect(cleanSettings({ targetName: 'x'.repeat(20) }).targetName).toHaveLength(12);
    expect(cleanSettings({ targetName: 42 }).targetName).toBe('');
    expect(cleanSettings({ signupLabel: '   ' }).signupLabel).toBe(DEFAULT_SETTINGS.signupLabel);
  });

  it('cleans the target score and keeps its name when no score is set', () => {
    expect(cleanSettings({ targetScore: -1 }).targetScore).toBe(0);
    expect(cleanSettings({ targetScore: 100000 }).targetScore).toBe(99999);
    expect(cleanSettings({ targetScore: 'not a number' }).targetScore).toBe(DEFAULT_SETTINGS.targetScore);
    expect(cleanSettings({ targetName: 'ZED', targetScore: 0 })).toMatchObject({ targetName: 'ZED', targetScore: 0 });
  });

  it('accepts only web links for the QR code', () => {
    expect(cleanUrl('https://example.com/join')).toBe('https://example.com/join');
    expect(cleanUrl('  http://example.com  ')).toBe('http://example.com/');
    expect(cleanUrl('javascript:alert(1)')).toBe('');
    expect(cleanUrl('example.com')).toBe('');
    expect(cleanUrl(42)).toBe('');
  });

  it('drops anything in the blocked list that is not an action id, and repeats', () => {
    expect(cleanSettings({ blocked: ['Find', 7, 'Find', null, 'Replace'] }).blocked).toEqual(['Find', 'Replace']);
  });

  it('cleans banned names and drops invalid, repeated, short, and long items', () => {
    expect(cleanSettings({ bannedNames: 'BAD' }).bannedNames).toEqual([]);
    expect(cleanSettings({ bannedNames: [null, 7, 'fuck', 'A-B!C', 'ab', 'ABCDEFGHIJKLM', 'GOOD', 'GOOD', 'b.a.d'] }).bannedNames)
      .toEqual(['FUCK', 'ABC', 'GOOD', 'BAD']);
  });

  it('keeps at most the configured number of distinct banned names in order', () => {
    const words = Array.from({ length: 60 }, (_, index) =>
      `WORD${String.fromCharCode(65 + Math.floor(index / 26))}${String.fromCharCode(65 + (index % 26))}`,
    );
    const cleaned = cleanSettings({ bannedNames: words }).bannedNames;
    expect(LIMITS.bannedNames).toBe(50);
    expect(cleaned).toEqual(words.slice(0, LIMITS.bannedNames));
  });

  it('saves and loads the same settings', () => {
    const storage = memoryStorage();
    const saved = saveSettings({
      ...DEFAULT_SETTINGS,
      eventName: 'Booth 4',
      lives: 0,
      keymap: 'win',
      targetName: 'ZED',
      targetScore: 3200,
      bannedNames: ['BAD', 'RUDEWORD'],
      blocked: ['Find'],
    }, storage);
    expect(loadSettings(storage)).toEqual(saved);
    expect(saved.keymap).toBe('win');
    expect(saved).toMatchObject({ targetName: 'ZED', targetScore: 3200 });
    expect(saved.bannedNames).toEqual(['BAD', 'RUDEWORD']);
  });

  it('keeps banned names from settings without an address override', () => {
    const settings = { ...DEFAULT_SETTINGS, bannedNames: ['BAD'] };
    expect(withQuery(settings, new URLSearchParams('bannedNames=OTHER')).bannedNames).toEqual(['BAD']);
  });

  it('finds an address for the take-home card that a phone can open', () => {
    expect(cardPageUrl('', 'https://play.example.com/?seed=7')).toBe('https://play.example.com/card.html');
    expect(cardPageUrl('', 'https://example.com/booth/index.html#x')).toBe('https://example.com/booth/card.html');
    expect(cardPageUrl('https://play.example.com/', 'http://127.0.0.1:5173/')).toBe('https://play.example.com/card.html');
    expect(cardPageUrl('', 'http://localhost:5173/')).toBe('');
    expect(cardPageUrl('', 'http://127.0.0.1:5173/')).toBe('');
    expect(cardPageUrl('', 'file:///Users/booth/game/index.html')).toBe('');
    expect(cardPageUrl('not an address', 'http://localhost:5173/')).toBe('');
  });

  it('knows two decks and falls back to the IDE deck', () => {
    expect(cleanSettings({ deck: 'arena' }).deck).toBe('arena');
    expect(cleanSettings({ deck: 'chess' }).deck).toBe('ide');
    expect(withQuery(DEFAULT_SETTINGS, new URLSearchParams('deck=arena')).deck).toBe('arena');
  });

  it('defaults the level to all and cleans invalid level values', () => {
    expect(DEFAULT_SETTINGS.level).toBe('all');
    expect(cleanSettings({ level: 'simple' }).level).toBe('simple');
    expect(cleanSettings({ level: 'hard' }).level).toBe('all');
    expect(cleanSettings({ level: 1 }).level).toBe('all');
  });

  it('offers the drill unless staff or the address turn it off', () => {
    expect(DEFAULT_SETTINGS.drill).toBe(true);
    expect(cleanSettings({ drill: false }).drill).toBe(false);
    expect(cleanSettings({ drill: 'no' }).drill).toBe(true);
    expect(withQuery(DEFAULT_SETTINGS, new URLSearchParams('drill=0')).drill).toBe(false);
    expect(withQuery({ ...DEFAULT_SETTINGS, drill: false }, new URLSearchParams('drill=1')).drill).toBe(true);
    expect(withQuery({ ...DEFAULT_SETTINGS, drill: false }, new URLSearchParams('')).drill).toBe(false);
  });

  it('lets the address override stored settings for one visit', () => {
    const stored = { ...DEFAULT_SETTINGS, seconds: 90, mute: false };
    const session = withQuery(stored, new URLSearchParams('seconds=20&mute=1&keymap=win&fkeys=0&nav=1&seed=7'));
    expect(session).toMatchObject({ seconds: 20, mute: true, keymap: 'win', functionKeys: false, navigationKeys: true, seed: 7 });
    expect(withQuery(stored, new URLSearchParams('')).seed).toBeNull();
    expect(withQuery(stored, new URLSearchParams('')).seconds).toBe(90);
    expect(withQuery(stored, new URLSearchParams('keymap=dvorak')).keymap).toBe('auto');
  });

  it('lets the address override the level for one visit', () => {
    expect(withQuery(DEFAULT_SETTINGS, new URLSearchParams('level=simple')).level).toBe('simple');
    expect(withQuery({ ...DEFAULT_SETTINGS, level: 'simple' }, new URLSearchParams('level=all')).level).toBe('all');
  });

  it('saves and loads the simple level', () => {
    const storage = memoryStorage();
    const saved = saveSettings({ ...DEFAULT_SETTINGS, level: 'simple' }, storage);

    expect(saved.level).toBe('simple');
    expect(loadSettings(storage).level).toBe('simple');
  });

  it('lets the address override the target for one visit', () => {
    const stored = { ...DEFAULT_SETTINGS, targetName: 'ZED', targetScore: 1200 };
    expect(withQuery(stored, new URLSearchParams('target=3200&targetname=GUEST'))).toMatchObject({
      targetName: 'GUEST',
      targetScore: 3200,
    });
    expect(withQuery(stored, new URLSearchParams('')).targetName).toBe('ZED');
    expect(withQuery(stored, new URLSearchParams('')).targetScore).toBe(1200);
  });
});
