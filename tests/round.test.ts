import { describe, expect, it } from 'vitest';
import { promptOrder, Round, type RoundEvent, speedPoints, streakFactor } from '../src/engine/round.ts';
import { createRng } from '../src/engine/rng.ts';
import { isSimple } from '../src/engine/simple.ts';
import type { Chord, DeckEntry, Sequence, Tier } from '../src/engine/types.ts';

const chord = (code: string, mods = ''): Chord => ({
  kind: 'chord', code,
  meta: mods.includes('meta'), ctrl: mods.includes('ctrl'), alt: mods.includes('alt'), shift: mods.includes('shift'),
});
const entry = (id: string, tier: Tier, code: string): DeckEntry => ({
  id, name: id, blurb: '', group: 'Test', tier, effect: 'popup', keys: chord(code, 'meta'), also: [], reach: 'tab',
});
const sequence = (codes: string[]): Sequence => ({ kind: 'seq', codes });
const sequenceEntry = (codes: string[]): DeckEntry => ({
  id: 'sequence', name: 'sequence', blurb: '', group: 'Test', tier: 1, effect: 'popup',
  keys: sequence(codes), also: [chord('KeyZ', 'meta')], reach: 'tab',
});
const deck: DeckEntry[] = [
  entry('a', 1, 'KeyA'), entry('b', 1, 'KeyB'), entry('c', 1, 'KeyC'),
  entry('d', 2, 'KeyD'), entry('e', 2, 'KeyE'), entry('f', 3, 'KeyF'),
];
const WRONG = chord('KeyZ', 'meta');
const types = (events: RoundEvent[]) => events.map((e) => e.type);

function started(config = {}) {
  const round = new Round(deck, { seed: 7, ...config });
  const first = round.start(0);
  return { round, first };
}

function startedSequence(codes: string[], config = {}) {
  const round = new Round([sequenceEntry(codes)], { seed: 7, ...config });
  const first = round.start(0);
  return { round, first };
}

describe('scoring', () => {
  it('pays 100 for a fast hit and falls to 40 at the hint time', () => {
    expect(speedPoints(300, 2000)).toBe(100);
    expect(speedPoints(700, 2000)).toBe(100);
    expect(speedPoints(1350, 2000)).toBe(70);
    expect(speedPoints(2000, 2000)).toBe(40);
    expect(speedPoints(5000, 2000)).toBe(40);
  });

  it('grows the streak bonus to double and no further', () => {
    expect(streakFactor(0)).toBe(1);
    expect(streakFactor(1)).toBe(1);
    expect(streakFactor(2)).toBeCloseTo(1.1);
    expect(streakFactor(11)).toBe(2);
    expect(streakFactor(40)).toBe(2);
  });
});

describe('round defaults', () => {
  it('uses the configured default skip grace and wrong-input lock', () => {
    const config = new Round(deck).config;
    expect(config).toMatchObject({ skipGraceMs: 700, wrongLockMs: 350, teachFirst: false });
    expect(deck.every((entry) => config.askable(entry))).toBe(true);
  });
});

describe('prompt order', () => {
  it('shows tier 1 first, then 2, then 3, and is the same for the same seed', () => {
    const order = promptOrder(deck, createRng(3)).map((e) => e.tier);
    expect(order).toEqual([1, 1, 1, 2, 2, 3]);
    const again = promptOrder(deck, createRng(3)).map((e) => e.id);
    expect(promptOrder(deck, createRng(3)).map((e) => e.id)).toEqual(again);
  });
});

describe('prompts that may not be asked', () => {
  const answer = (round: Round, now: number) =>
    round.attempt(round.current!.entry.keys as Chord, now);

  it('omits entries that are never askable while cycling through the others', () => {
    const entries = [
      entry('a', 1, 'KeyA'), entry('b', 1, 'KeyB'), entry('c', 1, 'KeyC'), entry('d', 2, 'KeyD'),
      entry('blocked-e', 2, 'KeyE'), entry('blocked-f', 3, 'KeyF'),
    ];
    const round = new Round(entries, {
      seed: 7,
      lockMs: 0,
      askable: ({ id }) => !id.startsWith('blocked-'),
    });
    const prompts: string[] = [];

    round.start(0);
    for (let index = 0; index < 12; index++) {
      prompts.push(round.current!.entry.id);
      answer(round, (index + 1) * 100);
    }

    expect(prompts).not.toContain('blocked-e');
    expect(prompts).not.toContain('blocked-f');
    expect(new Set(prompts)).toEqual(new Set(['a', 'b', 'c', 'd']));
  });

  it('drops an entry made unaskable after filling the queue', () => {
    const entries = [entry('a', 1, 'KeyA'), entry('b', 1, 'KeyB'), entry('c', 1, 'KeyC')];
    const expectedOrder = promptOrder(entries, createRng(13));
    let refusedId: string | null = null;
    const round = new Round(entries, {
      seed: 13,
      lockMs: 0,
      askable: ({ id }) => id !== refusedId,
    });

    round.start(0);
    answer(round, 100);
    expect(round.current!.entry.id).toBe(expectedOrder[1]!.id);
    refusedId = expectedOrder[2]!.id;
    answer(round, 200);

    expect(round.current!.entry.id).not.toBe(expectedOrder[2]!.id);
    expect(round.current!.entry.id).not.toBe(refusedId);
  });

  it('asks an entry again when it becomes askable for the next refill', () => {
    const entries = [entry('a', 1, 'KeyA'), entry('b', 1, 'KeyB'), entry('c', 1, 'KeyC')];
    const expectedOrder = promptOrder(entries, createRng(13));
    let refusedId: string | null = null;
    const round = new Round(entries, {
      seed: 13,
      lockMs: 0,
      askable: ({ id }) => id !== refusedId,
    });

    round.start(0);
    refusedId = expectedOrder[1]!.id;
    answer(round, 100);
    expect(round.current!.entry.id).toBe(expectedOrder[2]!.id);

    refusedId = null;
    answer(round, 200);
    const afterRefill: string[] = [];
    for (let index = 0; index < entries.length; index++) {
      afterRefill.push(round.current!.entry.id);
      answer(round, (index + 3) * 100);
    }

    expect(afterRefill).toContain(expectedOrder[1]!.id);
  });

  it('keeps prompting when every entry is unaskable', () => {
    const round = new Round(deck.slice(0, 3), { lockMs: 0, askable: () => false });

    expect(round.start(0).map(({ type }) => type)).toEqual(['prompt']);
    expect(round.current).not.toBeNull();
    expect(answer(round, 100).map(({ type }) => type)).toEqual(['hit', 'prompt']);
    expect(round.state).toBe('playing');
    expect(round.current).not.toBeNull();
  });

  it('ignores askable in once mode and asks the supplied entries in order', () => {
    let calls = 0;
    const entries = deck.slice(0, 3);
    const round = new Round(entries, {
      once: true,
      lockMs: 0,
      askable: () => {
        calls += 1;
        return false;
      },
    });
    round.start(0);
    const prompts = [round.current!.entry.id];
    for (let index = 0; index < entries.length; index++) {
      expect(round.current!.entry.id).toBe(entries[index]!.id);
      const events = answer(round, (index + 1) * 100);
      const next = events.find((event) => event.type === 'prompt');
      if (next?.type === 'prompt') prompts.push(next.entry.id);
    }

    expect(prompts).toEqual(entries.map(({ id }) => id));
    expect(calls).toBe(0);
  });

  it.each([1, 2, 3])('keeps the first pass order for the default predicate with seed %i', (seed) => {
    const entries = Array.from({ length: 12 }, (_, index) => entry(
      `seed-${index}`,
      ((index % 3) + 1) as Tier,
      `Key${String.fromCharCode(65 + index)}`,
    ));
    const expected = promptOrder(entries, createRng(seed)).map(({ id }) => id);
    const round = new Round(entries, { seed, lockMs: 0 });
    const prompts: string[] = [];

    round.start(0);
    for (let index = 0; index < entries.length; index++) {
      prompts.push(round.current!.entry.id);
      answer(round, (index + 1) * 100);
    }

    expect(prompts).toEqual(expected);
  });

  it('warms up on askable simple entries', () => {
    const entries = [
      entry('refused-simple', 1, 'KeyA'),
      entry('simple-b', 1, 'KeyB'),
      entry('simple-c', 2, 'KeyC'),
      { ...entry('complex', 3, 'KeyD'), keys: chord('KeyD', 'meta ctrl alt') },
    ];
    const round = new Round(entries, {
      seed: 7,
      warmUp: 2,
      lockMs: 0,
      askable: ({ id }) => id !== 'refused-simple',
    });
    const firstPrompts: DeckEntry[] = [];

    round.start(0);
    firstPrompts.push(round.current!.entry);
    answer(round, 100);
    firstPrompts.push(round.current!.entry);

    expect(firstPrompts.map(({ id }) => id).sort()).toEqual(['simple-b', 'simple-c']);
    expect(firstPrompts.every(({ keys }) => isSimple(keys))).toBe(true);
  });
});

describe('Round', () => {
  it('starts with a prompt and scores a clean hit', () => {
    const { round, first } = started();
    expect(types(first)).toEqual(['prompt']);
    const current = round.current!;
    const events = round.attempt(current.entry.keys as Chord, 500);
    expect(types(events)).toEqual(['hit', 'prompt']);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.outcome).toBe('hit');
    expect(hit.record.ms).toBe(500);
    expect(hit.record.points).toBe(100);
    expect(round.score).toBe(100);
    expect(round.current?.step).toBe(0);
  });

  it('advances a two-key sequence without scoring, then scores only its final press', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE'], { hintAfterMs: 5000, lockMs: 0 });
    expect(round.current?.step).toBe(0);
    const first = round.attempt(chord('KeyQ'), 250);
    expect(types(first)).toEqual(['step']);
    expect(first[0]).toEqual({ type: 'step', entry: round.current!.entry, done: 1, of: 2 });
    expect(round.current?.step).toBe(1);
    expect(round.score).toBe(0);
    expect(round.lives).toBe(3);

    const second = round.attempt(chord('KeyE'), 250);
    expect(types(second)).toEqual(['hit', 'prompt']);
    const hit = second[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.ms).toBe(250);
    expect(hit.record.points).toBe(100);
    expect(round.current?.step).toBe(0);

    round.attempt(chord('KeyQ'), 500);
    const nextHit = round.attempt(chord('KeyE'), 500)[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(nextHit.streak).toBe(2);
    expect(nextHit.record.points).toBe(110);
  });

  it('completes a four-key sequence and grants 250 ms for each extra key', () => {
    const { round } = startedSequence(['KeyQ', 'KeyW', 'KeyE', 'KeyR'], { hintAfterMs: 5000 });
    expect(types(round.attempt(chord('KeyQ'), 300))).toEqual(['step']);
    expect(types(round.attempt(chord('KeyW'), 600))).toEqual(['step']);
    expect(types(round.attempt(chord('KeyE'), 900))).toEqual(['step']);
    const events = round.attempt(chord('KeyR'), 1200);
    expect(types(events)).toEqual(['hit', 'prompt']);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.ms).toBe(1200);
    expect(hit.record.points).toBe(100);
  });

  it('charges a life and resets a partial sequence on a wrong press, ignoring alternatives', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE', 'KeyR'], { wrongLockMs: 0 });
    expect(types(round.attempt(chord('KeyQ'), 100))).toEqual(['step']);
    expect(types(round.attempt(WRONG, 200))).toEqual(['wrong', 'hint']);
    expect(round.lives).toBe(2);
    expect(round.current?.hintShown).toBe(true);
    expect(round.current?.step).toBe(0);

    expect(types(round.attempt(chord('KeyE'), 300))).toEqual(['wrong']);
    expect(round.current?.step).toBe(0);
    expect(types(round.attempt(chord('KeyQ'), 400))).toEqual(['step']);
    expect(types(round.attempt(chord('KeyE'), 500))).toEqual(['step']);
    expect(types(round.attempt(chord('KeyR'), 600))).toEqual(['hit', 'prompt']);
  });

  it('does not accept a sequence key when Shift is held', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE'], { wrongLockMs: 0 });
    expect(types(round.attempt(chord('KeyQ', 'shift'), 100))).toEqual(['wrong', 'hint']);
    expect(round.current?.step).toBe(0);
    expect(round.lives).toBe(2);
    expect(types(round.attempt(chord('KeyQ'), 200))).toEqual(['step']);
  });

  it('marks a completed sequence hinted when the hint time has passed', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE'], { hintAfterMs: 500 });
    expect(types(round.attempt(chord('KeyQ'), 300))).toEqual(['step']);
    const events = round.attempt(chord('KeyE'), 500);
    expect(types(events)).toEqual(['hint', 'hit', 'prompt']);
    const hit = events[1] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.outcome).toBe('hinted');
    expect(hit.record.ms).toBe(500);
    expect(hit.record.points).toBe(20);
  });

  it('resets a half-pressed sequence when the prompt is skipped', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE'], { hintAfterMs: 300, skipAfterMs: 1000 });
    expect(types(round.attempt(chord('KeyQ'), 200))).toEqual(['step']);
    expect(types(round.tick(1000))).toEqual(['hint', 'skip', 'prompt']);
    expect(round.current?.step).toBe(0);
    expect(round.current?.hintShown).toBe(false);
    expect(round.summary().skipped).toBe(1);
  });

  it('shows the hint after two seconds and pays a hinted hit 20 points times the tier', () => {
    const { round } = started();
    expect(types(round.tick(1999))).toEqual([]);
    expect(types(round.tick(2000))).toEqual(['hint']);
    expect(types(round.tick(2100))).toEqual([]);
    const events = round.attempt(round.current!.entry.keys as Chord, 2500);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.outcome).toBe('hinted');
    expect(hit.record.points).toBe(20);
    expect(hit.streak).toBe(0);
  });

  it('takes a life for a wrong press, shows the answer, and keeps the same prompt', () => {
    const { round } = started();
    const before = round.current!.entry.id;
    const events = round.attempt(WRONG, 400);
    expect(types(events)).toEqual(['wrong', 'hint']);
    expect(round.lives).toBe(2);
    expect(round.current!.entry.id).toBe(before);
    expect(round.current!.hintShown).toBe(true);
  });

  it('ignores presses during skip grace, then counts one after grace ends', () => {
    const { round } = started({ hintAfterMs: 5000, skipAfterMs: 1000, skipGraceMs: 300, wrongLockMs: 0 });
    const skipped = round.tick(1000);
    expect(types(skipped)).toEqual(['skip', 'prompt']);
    const currentId = round.current!.entry.id;

    expect(round.attempt(WRONG, 1100)).toEqual([]);
    expect(round.lives).toBe(3);
    expect(round.current!.entry.id).toBe(currentId);
    expect(types(round.attempt(WRONG, 1301))).toEqual(['wrong', 'hint']);
    expect(round.lives).toBe(2);
  });

  it('accepts a press exactly when skip grace ends', () => {
    const { round } = started({ hintAfterMs: 5000, skipAfterMs: 1000, skipGraceMs: 300, wrongLockMs: 0 });
    round.tick(1000);

    expect(types(round.attempt(WRONG, 1300))).toEqual(['wrong', 'hint']);
    expect(round.lives).toBe(2);
  });

  it('ignores both late keys from a skipped two-key combo during skip grace', () => {
    const next = entry('next', 1, 'KeyA');
    const round = new Round([sequenceEntry(['KeyQ', 'KeyE']), next], {
      once: true, hintAfterMs: 5000, skipAfterMs: 1000, skipGraceMs: 700,
    });
    round.start(0);

    expect(types(round.tick(1000))).toEqual(['skip', 'prompt']);
    expect(round.current!.entry).toBe(next);
    expect(round.attempt(chord('KeyQ'), 1050)).toEqual([]);
    expect(round.attempt(chord('KeyE'), 1100)).toEqual([]);
    expect(round.lives).toBe(3);
    expect(round.current!.entry).toBe(next);
  });

  it('ignores another wrong press during wrong lock, then accepts one after it', () => {
    const { round } = started({ wrongLockMs: 350 });
    expect(types(round.attempt(WRONG, 100))).toEqual(['wrong', 'hint']);
    expect(round.attempt(WRONG, 200)).toEqual([]);
    expect(round.lives).toBe(2);
    expect(types(round.attempt(WRONG, 451))).toEqual(['wrong']);
    expect(round.lives).toBe(1);
  });

  it('accepts a wrong press exactly when wrong lock ends', () => {
    const { round } = started({ wrongLockMs: 350 });
    round.attempt(WRONG, 100);

    expect(types(round.attempt(WRONG, 450))).toEqual(['wrong']);
    expect(round.lives).toBe(1);
  });

  it('charges only one life for three quick wrong keys on a sequence', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE', 'KeyR'], { wrongLockMs: 350 });
    expect(types(round.attempt(WRONG, 100))).toEqual(['wrong', 'hint']);
    expect(round.attempt(WRONG, 200)).toEqual([]);
    expect(round.attempt(WRONG, 300)).toEqual([]);
    expect(round.lives).toBe(2);
    expect(round.summary().wrong).toBe(1);
  });

  it('ignores a correct press during wrong lock and accepts it at the boundary as hinted', () => {
    const { round } = started({ wrongLockMs: 350 });
    const correct = round.current!.entry.keys as Chord;
    round.attempt(WRONG, 100);

    expect(round.attempt(correct, 200)).toEqual([]);
    expect(round.lives).toBe(2);
    const events = round.attempt(correct, 450);
    expect(types(events)).toEqual(['hit', 'prompt']);
    expect((events[0] as Extract<RoundEvent, { type: 'hit' }>).record.outcome).toBe('hinted');
  });

  it('keeps hints, skips, and the round timer running while input is locked', () => {
    const { round } = started({
      durationMs: 500, hintAfterMs: 100, skipAfterMs: 300, lockMs: 1000, skipGraceMs: 700,
    });
    round.attempt(round.current!.entry.keys as Chord, 100);

    expect(types(round.tick(200))).toEqual(['hint']);
    expect(types(round.tick(400))).toEqual(['skip', 'prompt']);
    expect(types(round.tick(500))).toEqual(['over']);
    expect(round.summary().reason).toBe('time');
  });

  it('preserves immediate input handling when both new locks are zero', () => {
    const { round } = startedSequence(['KeyQ', 'KeyE'], {
      lives: 0, hintAfterMs: 5000, skipAfterMs: 100, skipGraceMs: 0, wrongLockMs: 0,
    });
    expect(types(round.attempt(WRONG, 10))).toEqual(['wrong', 'hint']);
    expect(types(round.attempt(WRONG, 20))).toEqual(['wrong']);
    expect(types(round.tick(100))).toEqual(['skip', 'prompt']);
    expect(types(round.attempt(WRONG, 101))).toEqual(['wrong', 'hint']);
    expect(round.summary().wrong).toBe(3);
  });

  it('ends when the lives run out', () => {
    const { round } = started({ wrongLockMs: 0 });
    round.attempt(WRONG, 300);
    round.attempt(WRONG, 600);
    const events = round.attempt(WRONG, 900);
    expect(types(events)).toEqual(['wrong', 'over']);
    expect(round.state).toBe('over');
    expect(round.summary().reason).toBe('lives');
    expect(round.attempt(WRONG, 1000)).toEqual([]);
  });

  it('never ends on wrong presses when lives are off', () => {
    const { round } = started({ lives: 0, wrongLockMs: 0 });
    for (let i = 1; i <= 10; i++) round.attempt(WRONG, i * 100);
    expect(round.state).toBe('playing');
    expect(round.summary().wrong).toBe(10);
  });

  it('ignores presses during the short lock after a hit', () => {
    const { round } = started();
    round.attempt(round.current!.entry.keys as Chord, 500);
    expect(round.attempt(WRONG, 600)).toEqual([]);
    expect(round.lives).toBe(3);
    expect(types(round.attempt(WRONG, 800))).toEqual(['wrong', 'hint']);
  });

  it('skips a prompt nobody answers so the round cannot get stuck', () => {
    const { round } = started();
    const before = round.current!.entry.id;
    round.tick(2000);
    const events = round.tick(8000);
    expect(types(events)).toEqual(['skip', 'prompt']);
    expect(round.current!.entry.id).not.toBe(before);
    expect(round.summary().skipped).toBe(1);
  });

  it('ends on time', () => {
    const { round } = started({ durationMs: 5000 });
    expect(round.timeLeft(1000)).toBe(4000);
    expect(types(round.tick(5000))).toEqual(['over']);
    expect(round.summary().reason).toBe('time');
    expect(round.timeLeft(9000)).toBe(0);
  });

  it('builds a streak on clean hits and pays more for it', () => {
    const { round } = started();
    let now = 0;
    const points: number[] = [];
    for (let i = 0; i < 3; i++) {
      now += 600;
      const events = round.attempt(round.current!.entry.keys as Chord, now);
      points.push((events[0] as Extract<RoundEvent, { type: 'hit' }>).record.points);
    }
    expect(points).toEqual([100, 110, 120]);
    expect(round.summary().bestStreak).toBe(3);
  });

  it('never repeats a prompt back to back when the deck runs out', () => {
    const round = new Round(deck.slice(0, 2), { seed: 5, durationMs: 600_000 });
    round.start(0);
    let now = 0;
    let last = '';
    for (let i = 0; i < 40; i++) {
      const id = round.current!.entry.id;
      expect(id).not.toBe(last);
      last = id;
      now += 500;
      round.attempt(round.current!.entry.keys as Chord, now);
    }
  });

  it('lists the three worst prompts: skipped, then hinted, then the slowest hit', () => {
    const { round } = started({ lives: 0, durationMs: 600_000 });
    let now = 0;
    const ids: Record<string, string> = {};
    // 1: fast hit
    ids.fast = round.current!.entry.id; now += 400; round.attempt(round.current!.entry.keys as Chord, now);
    // 2: slow clean hit
    ids.slow = round.current!.entry.id; now += 1800; round.attempt(round.current!.entry.keys as Chord, now);
    // 3: hinted hit
    ids.hinted = round.current!.entry.id; now += 3000; round.attempt(round.current!.entry.keys as Chord, now);
    // 4: skipped
    ids.skipped = round.current!.entry.id; now += 8000; round.tick(now);
    const summary = round.summary();
    expect(summary.slowest.map((r) => r.entry.id)).toEqual([ids.skipped, ids.hinted, ids.slow]);
    expect(summary.hits).toBe(2);
    expect(summary.hinted).toBe(1);
    expect(summary.medianMs).toBe(1100);
  });

  it('plays the same round for the same seed', () => {
    const play = () => {
      const round = new Round(deck, { seed: 42, durationMs: 600_000 });
      round.start(0);
      const seen: string[] = [];
      let now = 0;
      for (let i = 0; i < 15; i++) {
        seen.push(round.current!.entry.id);
        now += 500;
        round.attempt(round.current!.entry.keys as Chord, now);
      }
      return seen;
    };
    expect(play()).toEqual(play());
  });
});

describe('Round once mode', () => {
  it('shows entries in their given order regardless of tier', () => {
    const entries = [deck[5]!, deck[1]!, deck[3]!];
    const round = new Round(entries, { once: true, lockMs: 0, durationMs: 600_000 });
    const prompts: string[] = [];
    prompts.push(round.start(0)[0]!.type === 'prompt' ? round.current!.entry.id : '');

    for (let i = 0; i < entries.length; i++) {
      const current = round.current!;
      const events = round.attempt(current.entry.keys as Chord, (i + 1) * 500);
      if (i < entries.length - 1) {
        const prompt = events.find((event) => event.type === 'prompt');
        expect(prompt?.type).toBe('prompt');
        if (prompt?.type === 'prompt') prompts.push(prompt.entry.id);
      } else {
        expect(types(events)).toEqual(['hit', 'over']);
      }
    }

    expect(prompts).toEqual(entries.map((item) => item.id));
  });

  it('asks each duplicate-id array element once and in order', () => {
    const entries = [entry('same', 3, 'KeyX'), entry('same', 1, 'KeyY'), entry('next', 2, 'KeyZ')];
    const round = new Round(entries, { once: true, lockMs: 0, durationMs: 600_000 });
    const promptCodes: string[] = [];
    const initial = round.start(0)[0];
    if (initial?.type === 'prompt') promptCodes.push((initial.entry.keys as Chord).code);

    for (let i = 0; i < entries.length; i++) {
      const current = round.current!;
      const events = round.attempt(current.entry.keys as Chord, (i + 1) * 500);
      for (const event of events) {
        if (event.type === 'prompt') promptCodes.push((event.entry.keys as Chord).code);
      }
    }

    expect(promptCodes).toEqual(['KeyX', 'KeyY', 'KeyZ']);
    expect(round.summary().records).toHaveLength(3);
  });

  it('ends after the third hit with a done summary and three records', () => {
    const entries = deck.slice(0, 3);
    const round = new Round(entries, { once: true, lockMs: 0, durationMs: 600_000 });
    round.start(0);
    let events: RoundEvent[] = [];

    for (let i = 0; i < entries.length; i++) {
      const current = round.current!;
      events = round.attempt(current.entry.keys as Chord, (i + 1) * 500);
    }

    expect(types(events)).toEqual(['hit', 'over']);
    expect(events[1]).toEqual({ type: 'over', reason: 'done' });
    expect(round.summary().reason).toBe('done');
    expect(round.summary().records).toHaveLength(3);
  });

  it('ends with done when the last entry is answered after its hint', () => {
    const round = new Round([deck[0]!], { once: true, hintAfterMs: 100, skipAfterMs: 1000 });
    round.start(0);
    const events = round.attempt(round.current!.entry.keys as Chord, 100);

    expect(types(events)).toEqual(['hint', 'hit', 'over']);
    expect(events[2]).toEqual({ type: 'over', reason: 'done' });
    expect(round.summary().records[0]?.outcome).toBe('hinted');
  });

  it('ends with done when the last entry is skipped', () => {
    const round = new Round([deck[0]!], { once: true, hintAfterMs: 50, skipAfterMs: 100 });
    round.start(0);
    const events = round.tick(100);

    expect(types(events)).toEqual(['hint', 'skip', 'over']);
    expect(events[2]).toEqual({ type: 'over', reason: 'done' });
    expect(round.summary().records[0]?.outcome).toBe('skipped');
  });

  it('does not ask a skipped entry again', () => {
    const entries = deck.slice(0, 3);
    const round = new Round(entries, {
      once: true, hintAfterMs: 5000, skipAfterMs: 100, lockMs: 0, skipGraceMs: 0, durationMs: 600_000,
    });
    round.start(0);
    const skippedId = round.current!.entry.id;
    const skipped = round.tick(100);
    expect(types(skipped)).toEqual(['skip', 'prompt']);
    expect(round.current!.entry.id).toBe(entries[1]!.id);
    const hit = round.attempt(round.current!.entry.keys as Chord, 200);
    expect(hit.find((event) => event.type === 'prompt')).toMatchObject({
      type: 'prompt', entry: entries[2],
    });
    expect(round.current!.entry.id).not.toBe(skippedId);
  });

  it('does not charge a late skipped-entry press against the next once-mode entry', () => {
    const entries = [deck[0]!, sequenceEntry(['KeyQ', 'KeyE']), deck[2]!];
    const round = new Round(entries, {
      once: true, lockMs: 0, hintAfterMs: 5000, skipAfterMs: 100, skipGraceMs: 700,
      durationMs: 600_000,
    });
    round.start(0);
    round.attempt(round.current!.entry.keys as Chord, 50);
    expect(round.current!.entry).toBe(entries[1]);

    expect(types(round.tick(150))).toEqual(['skip', 'prompt']);
    expect(round.current!.entry).toBe(entries[2]);
    expect(round.attempt(chord('KeyQ'), 200)).toEqual([]);
    expect(round.lives).toBe(3);
    expect(round.current!.entry).toBe(entries[2]);
  });

  it('keeps time as the reason when the timer runs out', () => {
    const round = new Round(deck.slice(0, 3), { once: true, durationMs: 100 });
    round.start(0);

    expect(types(round.tick(100))).toEqual(['over']);
    expect(round.summary().reason).toBe('time');
  });

  it('keeps lives as the reason when the last life is lost', () => {
    const round = new Round(deck.slice(0, 3), { once: true, lives: 1, wrongLockMs: 350 });
    round.start(0);

    const events = round.attempt(WRONG, 100);
    expect(types(events)).toEqual(['wrong', 'over']);
    expect(events[1]).toEqual({ type: 'over', reason: 'lives' });
    expect(round.summary().reason).toBe('lives');
  });

  it('supports sequence steps before ending on its final hit', () => {
    const round = new Round([sequenceEntry(['KeyQ', 'KeyE'])], {
      once: true, hintAfterMs: 5000, lockMs: 0,
    });
    round.start(0);

    expect(types(round.attempt(chord('KeyQ'), 100))).toEqual(['step']);
    const events = round.attempt(chord('KeyE'), 200);
    expect(types(events)).toEqual(['hit', 'over']);
    expect(events[1]).toEqual({ type: 'over', reason: 'done' });
  });

  it('finishes the shortest drill and ignores actions after done', () => {
    const round = new Round([deck[0]!], { once: true, lockMs: 0 });
    round.start(0);

    const events = round.attempt(round.current!.entry.keys as Chord, 100);
    expect(types(events)).toEqual(['hit', 'over']);
    expect(round.state).toBe('over');
    expect(round.current).toBeNull();
    expect(round.tick(200)).toEqual([]);
    expect(round.attempt(WRONG, 200)).toEqual([]);
  });

  it('continues past three prompts when once mode is disabled', () => {
    const entries = deck.slice(0, 3);
    const round = new Round(entries, { once: false, lockMs: 0, durationMs: 600_000 });
    round.start(0);
    let events: RoundEvent[] = [];

    for (let i = 0; i < entries.length; i++) {
      const current = round.current!;
      events = round.attempt(current.entry.keys as Chord, (i + 1) * 500);
    }

    expect(types(events)).toEqual(['hit', 'prompt']);
    expect(round.state).toBe('playing');
    expect(round.current).not.toBeNull();
  });
});

describe('a taught first prompt', () => {
  it('starts with the prompt and its hint and never emits that hint again', () => {
    const round = new Round(deck, { seed: 7, teachFirst: true });
    const events = round.start(0);

    expect(types(events)).toEqual(['prompt', 'hint']);
    expect(events[0]).toMatchObject({ type: 'prompt', entry: round.current!.entry });
    expect(events[1]).toEqual({ type: 'hint', entry: round.current!.entry });
    expect(round.current?.hintShown).toBe(true);
    expect(round.tick(2000)).toEqual([]);
  });

  it('marks a correct chord answer taught, hinted, and streak-free with hinted points', () => {
    const round = new Round([entry('taught', 2, 'KeyA'), entry('next', 2, 'KeyB')], {
      seed: 7, teachFirst: true, lockMs: 0,
    });
    round.start(0);

    const events = round.attempt(round.current!.entry.keys as Chord, 100);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(types(events)).toEqual(['hit', 'prompt']);
    expect(hit.record).toMatchObject({ outcome: 'hinted', taught: true, points: 23 });
    expect(hit.streak).toBe(0);
  });

  it('scores a taught sequence with hinted points after its usual steps', () => {
    const { round, first } = startedSequence(['KeyQ', 'KeyE'], {
      teachFirst: true, lockMs: 0,
    });
    expect(types(first)).toEqual(['prompt', 'hint']);

    expect(types(round.attempt(chord('KeyQ'), 100))).toEqual(['step']);
    const events = round.attempt(chord('KeyE'), 200);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(types(events)).toEqual(['hit', 'prompt']);
    expect(hit.record).toMatchObject({ outcome: 'hinted', taught: true, points: 20 });
    expect(hit.streak).toBe(0);
  });

  it('scores the second prompt normally and starts a streak of one', () => {
    const round = new Round(deck.slice(0, 2), {
      seed: 7, teachFirst: true, hintAfterMs: 2000, lockMs: 0,
    });
    round.start(0);
    round.attempt(round.current!.entry.keys as Chord, 100);

    expect(round.current?.hintShown).toBe(false);
    const events = round.attempt(round.current!.entry.keys as Chord, 600);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.outcome).toBe('hit');
    expect(hit.record.points).toBe(100);
    expect(Object.hasOwn(hit.record, 'taught')).toBe(false);
    expect(hit.streak).toBe(1);
  });

  it('does not charge wrong presses to lives or the summary, but records them and locks input', () => {
    const round = new Round([deck[0]!], {
      teachFirst: true, wrongLockMs: 350, lockMs: 0,
    });
    round.start(0);
    const currentEntry = round.current!.entry;

    const wrong = round.attempt(WRONG, 100);
    expect(types(wrong)).toEqual(['wrong']);
    expect(wrong[0]).toEqual({ type: 'wrong', entry: currentEntry, livesLeft: 3 });
    expect(round.lives).toBe(3);
    expect(round.summary().wrong).toBe(0);
    expect(round.attempt(WRONG, 200)).toEqual([]);

    const hit = round.attempt(currentEntry.keys as Chord, 450)[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.wrong).toBe(1);
    expect(round.lives).toBe(3);
    expect(round.state).toBe('playing');
  });

  it('continues after three wrong presses with three lives and retains their record count', () => {
    const round = new Round([deck[0]!], {
      teachFirst: true, wrongLockMs: 0, lockMs: 0,
    });
    round.start(0);

    for (const now of [100, 200, 300]) {
      expect(types(round.attempt(WRONG, now))).toEqual(['wrong']);
    }
    expect(round.state).toBe('playing');
    expect(round.lives).toBe(3);
    expect(round.summary().wrong).toBe(0);

    const hit = round.attempt(round.current!.entry.keys as Chord, 400)[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.wrong).toBe(3);
  });

  it('skips an unanswered taught prompt without a taught record and applies skip grace', () => {
    const round = new Round([deck[0]!, deck[1]!], {
      teachFirst: true, hintAfterMs: 5000, skipAfterMs: 1000, skipGraceMs: 700,
    });
    round.start(0);

    expect(types(round.tick(1000))).toEqual(['skip', 'prompt']);
    const skipped = round.summary().records[0]!;
    expect(skipped.outcome).toBe('skipped');
    expect(Object.hasOwn(skipped, 'taught')).toBe(false);
    expect(round.attempt(WRONG, 1100)).toEqual([]);
    expect(round.lives).toBe(3);
  });

  it('excludes the taught hit from hinted and slowest while retaining every record', () => {
    const round = new Round([deck[0]!], { teachFirst: true, lockMs: 0 });
    round.start(0);

    round.attempt(round.current!.entry.keys as Chord, 100);
    const nextHit = round.attempt(round.current!.entry.keys as Chord, 200)[0] as Extract<RoundEvent, { type: 'hit' }>;
    const summary = round.summary();

    expect(summary.hinted).toBe(0);
    expect(summary.records).toHaveLength(2);
    expect(summary.records[0]).toMatchObject({ outcome: 'hinted', taught: true });
    expect(Object.hasOwn(summary.records[1]!, 'taught')).toBe(false);
    expect(summary.slowest).toEqual([nextHit.record]);
    expect(summary.slowest.some((record) => record.taught === true)).toBe(false);
  });

  it('does not teach the first prompt in once mode', () => {
    const round = new Round(deck, { once: true, teachFirst: true });

    expect(types(round.start(0))).toEqual(['prompt']);
    expect(round.current?.hintShown).toBe(false);
  });

  it('keeps teachFirst false behavior unchanged', () => {
    const round = new Round(deck, { teachFirst: false, hintAfterMs: 100 });

    expect(types(round.start(0))).toEqual(['prompt']);
    expect(round.current?.hintShown).toBe(false);
    expect(types(round.tick(100))).toEqual(['hint']);
    const events = round.attempt(round.current!.entry.keys as Chord, 101);
    const hit = events[0] as Extract<RoundEvent, { type: 'hit' }>;
    expect(hit.record.outcome).toBe('hinted');
    expect(Object.hasOwn(hit.record, 'taught')).toBe(false);
  });
});

describe('a warm-up', () => {
  const mixedDeck: DeckEntry[] = [
    entry('simple-1', 1, 'KeyA'),
    { ...entry('complex-1', 1, 'KeyB'), keys: chord('KeyB', 'meta ctrl alt') },
    entry('simple-2', 2, 'KeyC'),
    { ...entry('complex-2', 2, 'KeyD'), keys: chord('KeyD', 'meta ctrl alt') },
    entry('simple-3', 3, 'KeyE'),
    { ...entry('complex-3', 3, 'KeyF'), keys: chord('KeyF', 'meta ctrl alt') },
  ];

  it('starts with the requested simple prompts, then asks each remaining entry once', () => {
    const round = new Round(mixedDeck, { seed: 7, warmUp: 3, lockMs: 0 });
    round.start(0);
    const order: DeckEntry[] = [];

    for (let index = 0; index < mixedDeck.length; index++) {
      order.push(round.current!.entry);
      round.attempt(round.current!.entry.keys as Chord, (index + 1) * 100);
    }

    expect(order.slice(0, 3).every(({ keys }) => keys.kind === 'chord' && Number(keys.meta) + Number(keys.ctrl) + Number(keys.alt) + Number(keys.shift) <= 1)).toBe(true);
    expect(new Set(order.map(({ id }) => id)).size).toBe(mixedDeck.length);
    expect(order.slice(3).map(({ id }) => id).sort()).toEqual(mixedDeck.filter(({ keys }) =>
      !(keys.kind === 'chord' && Number(keys.meta) + Number(keys.ctrl) + Number(keys.alt) + Number(keys.shift) <= 1),
    ).map(({ id }) => id).sort());
  });

  it('keeps promptOrder unchanged when warm-up is zero', () => {
    const expected = promptOrder(mixedDeck, createRng(7));
    const round = new Round(mixedDeck, { seed: 7, warmUp: 0, lockMs: 0 });

    round.start(0);
    const actual = [round.current!.entry];
    for (let index = 1; index < mixedDeck.length; index++) {
      round.attempt(round.current!.entry.keys as Chord, index * 100);
      actual.push(round.current!.entry);
    }

    expect(actual).toEqual(expected);
  });

  it('does not warm up a refill after the deck has been through once', () => {
    const entries = [
      { ...entry('tier-1-a', 1, 'KeyA'), keys: chord('KeyA', 'meta ctrl alt') },
      { ...entry('tier-1-b', 1, 'KeyB'), keys: chord('KeyB', 'meta ctrl alt') },
      entry('tier-2-a', 2, 'KeyC'),
      entry('tier-2-b', 2, 'KeyD'),
    ];
    const round = new Round(entries, { seed: 7, warmUp: 2, lockMs: 0 });
    round.start(0);

    for (let index = 0; index < entries.length; index++) {
      round.attempt(round.current!.entry.keys as Chord, (index + 1) * 100);
    }

    expect(round.current!.entry.tier).toBe(1);
  });

  it('keeps the supplied order when once mode is enabled', () => {
    const round = new Round(mixedDeck, { once: true, warmUp: 3, lockMs: 0 });

    round.start(0);
    const order = [round.current!.entry];
    for (let index = 1; index < mixedDeck.length; index++) {
      round.attempt(round.current!.entry.keys as Chord, index * 100);
      order.push(round.current!.entry);
    }

    expect(order).toEqual(mixedDeck);
  });

  it('teaches a simple first prompt when warm-up is enabled', () => {
    const round = new Round(mixedDeck, { seed: 7, warmUp: 1, teachFirst: true });
    const events = round.start(0);

    expect(events.map(({ type }) => type)).toEqual(['prompt', 'hint']);
    expect(isSimple(round.current!.entry.keys)).toBe(true);
  });
});
