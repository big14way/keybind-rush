import { describe, expect, it } from 'vitest';
import { IDE_DECK } from '../src/decks/ide.generated.ts';
import { detectPlatform, keyboardLock, playable } from '../src/platform.ts';
import type { Binding, Chord, DeckEntry, Platform, Reach } from '../src/engine/types.ts';

const chord = (code: string): Chord => ({
  kind: 'chord', code, meta: false, ctrl: false, alt: false, shift: false,
});

const entry = (
  id: string,
  keys: Binding = chord('KeyL'),
  options: { reach?: Reach; also?: Binding[] } = {},
): DeckEntry => ({
  id,
  name: id,
  blurb: '',
  group: '',
  tier: 1,
  effect: '',
  keys,
  also: options.also ?? [],
  reach: options.reach ?? 'tab',
});

const ordinary = entry('ordinary');
const functionKey = entry('function-key', chord('F6'));
const deleteKey = entry('delete-key', chord('Delete'));
const doubleTap = entry('double-tap', { kind: 'double', key: 'Shift' });
const sequence = entry('sequence', { kind: 'seq', codes: ['KeyA', 'KeyB'] });
const appOnly = entry('app-only', chord('KeyL'), { reach: 'app' });
const ordinaryWithDeleteAlternative = entry('ordinary-with-delete-alternative', chord('KeyD'), {
  also: [chord('Delete')],
});
const doubleTapWithHomeAlternative = entry('double-tap-with-home-alternative', doubleTap.keys, {
  also: [chord('Home')],
});
const fixtures = [
  ordinary,
  functionKey,
  deleteKey,
  doubleTap,
  sequence,
  appOnly,
  ordinaryWithDeleteAlternative,
  doubleTapWithHomeAlternative,
];

const ids = (entries: DeckEntry[]) => entries.map(({ id }) => id);

describe('detectPlatform', () => {
  it.each([
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'mac',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      'mac',
    ],
    [
      'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      'mac',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'win',
    ],
    [
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
      'win',
    ],
    [
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      'win',
    ],
  ] as const)('detects the platform from %s', (userAgent, expected) => {
    expect(detectPlatform(userAgent)).toBe(expected);
  });

  it('uses the platform hint when the user agent is empty', () => {
    expect(detectPlatform('', 'MacIntel')).toBe('mac');
    expect(detectPlatform('', 'Win32')).toBe('win');
  });

  it('defaults to Windows when there is no user agent or hint', () => {
    expect(detectPlatform('')).toBe('win');
  });
});

describe('playable', () => {
  const allKeys = { functionKeys: true, navigationKeys: true };

  it('includes app-only entries only when reach is app', () => {
    expect(playable(fixtures, 'tab', allKeys)).not.toContain(appOnly);
    expect(playable(fixtures, 'app', allKeys)).toContain(appOnly);
  });

  it('filters only function-key entries when function keys are unavailable', () => {
    const withoutFunctionKeys = playable(fixtures, 'app', { ...allKeys, functionKeys: false });
    expect(ids(withoutFunctionKeys)).toEqual(ids(fixtures.filter((item) => item !== functionKey)));
    expect(playable(fixtures, 'app', allKeys)).toContain(functionKey);
  });

  it('filters the Delete entry when navigation keys are unavailable', () => {
    expect(playable([deleteKey], 'tab', { ...allKeys, navigationKeys: false })).toEqual([]);
    expect(playable([deleteKey], 'tab', allKeys)).toEqual([deleteKey]);
  });

  it('keeps an ordinary chord entry when its alternative uses Delete', () => {
    expect(playable([ordinaryWithDeleteAlternative], 'tab', {
      ...allKeys,
      navigationKeys: false,
    })).toEqual([ordinaryWithDeleteAlternative]);
  });

  it('filters a non-chord main binding when an alternative uses a navigation key', () => {
    // This mirrors current behavior: alternatives are checked for navigation needs only when the main binding is not a chord.
    expect(playable([doubleTapWithHomeAlternative], 'tab', {
      ...allKeys,
      navigationKeys: false,
    })).toEqual([]);
  });

  it('keeps entries in order and does not change the input array', () => {
    const input = [...fixtures];
    const before = [...input];
    const result = playable(input, 'app', allKeys);

    expect(ids(result)).toEqual(ids(input));
    expect(input).toEqual(before);
  });

  it.each(['mac', 'win'] as const)('filters the real %s IDE deck', (platform: Platform) => {
    const deck = IDE_DECK[platform];
    const allAllowed = playable(deck, 'app', allKeys);
    const tabReach = playable(deck, 'tab', allKeys);
    const withoutFunctionKeys = playable(deck, 'app', { ...allKeys, functionKeys: false });

    expect(allAllowed).toEqual(deck);
    expect(tabReach.length).toBeLessThan(allAllowed.length);
    expect(withoutFunctionKeys.every((item) =>
      item.keys.kind !== 'chord' || !/^F(?:[1-9]|1[0-2])$/.test(item.keys.code),
    )).toBe(true);
  });
});

describe('keyboardLock', () => {
  it('returns null when the navigator has no usable keyboard lock', () => {
    expect(keyboardLock({})).toBeNull();
    expect(keyboardLock({ keyboard: {} })).toBeNull();
    expect(keyboardLock({ keyboard: { lock: 'not a function' } })).toBeNull();
  });

  it('returns a wrapper that calls keyboard.lock with its receiver and returns its promise', () => {
    const promise = Promise.resolve();
    let calls = 0;
    let receiver: object | undefined;
    let args: unknown[] = [];
    const keyboard = {
      lock(this: object, ...received: unknown[]) {
        calls += 1;
        receiver = this;
        args = received;
        return promise;
      },
    };
    const wrapped = keyboardLock({ keyboard });

    expect(wrapped).not.toBeNull();
    const result = wrapped!();
    expect(calls).toBe(1);
    expect(receiver).toBe(keyboard);
    expect(args).toEqual([]);
    expect(result).toBe(promise);
  });
});