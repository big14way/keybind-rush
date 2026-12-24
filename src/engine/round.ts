import { type Attempt, attemptMatches, sequenceStepMatches } from './input.ts';
import { createRng, shuffle } from './rng.ts';
import { warmUpFirst } from './simple.ts';
import type { DeckEntry, Tier } from './types.ts';

export interface RoundConfig {
  durationMs: number;
  /** Wrong presses allowed before the round ends. 0 means no limit. */
  lives: number;
  /** The answer lights up on the keyboard after this long. */
  hintAfterMs: number;
  /** A prompt nobody answers is skipped after this long, so the round can never get stuck. */
  skipAfterMs: number;
  /** After a hit, input is ignored for this long while the next prompt comes in. */
  lockMs: number;
  /** After a prompt is skipped, input is ignored for this long: a press aimed at the old prompt must not cost a life. */
  skipGraceMs: number;
  /** After a wrong press, input is ignored for this long, so the rest of a mistaken combo does not cost more lives. */
  wrongLockMs: number;
  /** Ask each entry once, in the order given, and end the round when the last one is answered or skipped. */
  once: boolean;
  /** Whether a prompt may be asked right now; it is called again each time a prompt is drawn, because the answer can change during a round. */
  askable: (entry: DeckEntry) => boolean;
  /** How many prompts at the start of a round are simple ones when the deck has them. */
  warmUp: number;
  /** Show the answer on the first prompt of a repeating round. */
  teachFirst: boolean;
  seed: number;
}

export const DEFAULT_ROUND: RoundConfig = {
  durationMs: 60_000,
  lives: 3,
  hintAfterMs: 2_000,
  skipAfterMs: 8_000,
  lockMs: 220,
  skipGraceMs: 700,
  wrongLockMs: 350,
  once: false,
  askable: () => true,
  warmUp: 0,
  teachFirst: false,
  seed: 1,
};

export type Outcome = 'hit' | 'hinted' | 'skipped';

export interface PromptRecord {
  entry: DeckEntry;
  outcome: Outcome;
  /** Time from the prompt appearing to the correct press (or to the skip). */
  ms: number;
  points: number;
  wrong: number;
  taught?: true;
}

export type RoundEvent =
  | { type: 'prompt'; entry: DeckEntry; index: number }
  | { type: 'hint'; entry: DeckEntry }
  | { type: 'step'; entry: DeckEntry; done: number; of: number }
  | { type: 'hit'; record: PromptRecord; streak: number; score: number }
  | { type: 'wrong'; entry: DeckEntry; livesLeft: number }
  | { type: 'skip'; record: PromptRecord }
  | { type: 'over'; reason: 'time' | 'lives' | 'done' };

export interface RoundSummary {
  score: number;
  hits: number;
  hinted: number;
  skipped: number;
  wrong: number;
  bestStreak: number;
  /** Median time of the hits made without a hint; null if there were none. */
  medianMs: number | null;
  /** Up to three prompts that went worst: skipped first, then hinted, then the slowest hits. */
  slowest: PromptRecord[];
  records: PromptRecord[];
  reason: 'time' | 'lives' | 'done';
}

const TIER_FACTOR: Record<Tier, number> = { 1: 1, 2: 1.15, 3: 1.3 };
const HINTED_POINTS = 20;

/** Points for a hit made without a hint: 100 up to 0.7 s, falling to 40 at the hint time. */
export function speedPoints(ms: number, hintAfterMs: number): number {
  const fast = 700;
  if (ms <= fast) return 100;
  const span = Math.max(1, hintAfterMs - fast);
  return Math.max(40, Math.round(100 - ((ms - fast) * 60) / span));
}

export function streakFactor(streak: number): number {
  return 1 + Math.min(Math.max(streak - 1, 0), 10) * 0.1;
}

/** Famous shortcuts first, then the harder tiers; reshuffled each time the deck runs out. */
export function promptOrder(entries: readonly DeckEntry[], random: () => number): DeckEntry[] {
  const order: DeckEntry[] = [];
  for (const tier of [1, 2, 3] as const) {
    order.push(...shuffle(entries.filter((entry) => entry.tier === tier), random));
  }
  return order;
}

/**
 * One 60-second round. It holds no timers and reads no clock: the caller passes the time in,
 * which keeps it easy to test and lets a bot play it at any speed.
 */
export class Round {
  readonly config: RoundConfig;
  private readonly entries: readonly DeckEntry[];
  private readonly random: () => number;
  private queue: DeckEntry[] = [];
  private firstQueue = true;
  private phase: 'ready' | 'playing' | 'over' = 'ready';
  private startedAt = 0;
  private shownAt = 0;
  private lockedUntil = 0;
  private hintShown = false;
  private wrongOnPrompt = 0;
  private sequenceStep = 0;
  private currentEntry: DeckEntry | null = null;
  private promptIndex = 0;
  private streak = 0;
  private bestStreak = 0;
  private livesLeft: number;
  private totalWrong = 0;
  private scoreTotal = 0;
  private overReason: 'time' | 'lives' | 'done' = 'time';
  private readonly records: PromptRecord[] = [];

  constructor(entries: readonly DeckEntry[], config: Partial<RoundConfig> = {}) {
    if (entries.length === 0) throw new Error('A round needs at least one deck entry');
    this.config = { ...DEFAULT_ROUND, ...config };
    this.entries = entries;
    this.random = createRng(this.config.seed);
    this.livesLeft = this.config.lives;
  }

  get state(): 'ready' | 'playing' | 'over' {
    return this.phase;
  }

  get score(): number {
    return this.scoreTotal;
  }

  get lives(): number {
    return this.livesLeft;
  }

  get current(): { entry: DeckEntry; hintShown: boolean; shownAt: number; step: number } | null {
    return this.currentEntry
      ? {
          entry: this.currentEntry,
          hintShown: this.hintShown,
          shownAt: this.shownAt,
          step: this.currentEntry.keys.kind === 'seq' ? this.sequenceStep : 0,
        }
      : null;
  }

  timeLeft(now: number): number {
    if (this.phase === 'ready') return this.config.durationMs;
    return Math.max(0, this.config.durationMs - (now - this.startedAt));
  }

  start(now: number): RoundEvent[] {
    if (this.phase !== 'ready') return [];
    this.phase = 'playing';
    this.startedAt = now;
    const prompt = this.nextPrompt(now);
    if (this.config.teachFirst && !this.config.once) {
      this.hintShown = true;
      return [prompt, { type: 'hint', entry: prompt.entry }];
    }
    return [prompt];
  }

  /** Call often (every frame is fine). Emits the hint, a skip, or the end of the round. */
  tick(now: number): RoundEvent[] {
    if (this.phase !== 'playing' || !this.currentEntry) return [];
    if (now - this.startedAt >= this.config.durationMs) return [this.finish('time')];
    const events: RoundEvent[] = [];
    const waited = now - this.shownAt;
    if (!this.hintShown && waited >= this.config.hintAfterMs) {
      this.hintShown = true;
      events.push({ type: 'hint', entry: this.currentEntry });
    }
    if (waited >= this.config.skipAfterMs) {
      const record: PromptRecord = {
        entry: this.currentEntry,
        outcome: 'skipped',
        ms: waited,
        points: 0,
        wrong: this.wrongOnPrompt,
      };
      this.records.push(record);
      this.streak = 0;
      this.lockedUntil = now + this.config.skipGraceMs;
      events.push({ type: 'skip', record }, ...this.advanceOrFinish(now));
    }
    return events;
  }

  attempt(attempt: Attempt, now: number): RoundEvent[] {
    if (this.phase !== 'playing' || !this.currentEntry) return [];
    const events = this.tick(now);
    if (this.state !== 'playing' || !this.currentEntry) return events;
    if (now < this.lockedUntil) return events;
    // A skip in the tick above brought in a new prompt; this press was aimed at the old one.
    if (events.some((event) => event.type === 'skip')) return events;

    const entry = this.currentEntry;
    const sequence = entry.keys.kind === 'seq' ? entry.keys : null;
    let matched = false;
    if (sequence) {
      matched = sequenceStepMatches(attempt, sequence, this.sequenceStep);
      if (matched) {
        this.sequenceStep += 1;
        if (this.sequenceStep < sequence.codes.length) {
          events.push({ type: 'step', entry, done: this.sequenceStep, of: sequence.codes.length });
          return events;
        }
      } else {
        this.sequenceStep = 0;
      }
    } else {
      matched = attemptMatches(attempt, entry);
    }
    if (matched) {
      const ms = now - this.shownAt;
      const hinted = this.hintShown;
      this.streak = hinted ? 0 : this.streak + 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const scoringMs = sequence ? Math.max(0, ms - 250 * (sequence.codes.length - 1)) : ms;
      const base = hinted ? HINTED_POINTS : speedPoints(scoringMs, this.config.hintAfterMs);
      const points = Math.round(base * TIER_FACTOR[entry.tier] * (hinted ? 1 : streakFactor(this.streak)));
      this.scoreTotal += points;
      const record: PromptRecord = {
        entry,
        outcome: hinted ? 'hinted' : 'hit',
        ms,
        points,
        wrong: this.wrongOnPrompt,
        ...(this.isTaughtPrompt() ? { taught: true as const } : {}),
      };
      this.records.push(record);
      events.push({ type: 'hit', record, streak: this.streak, score: this.scoreTotal });
      this.lockedUntil = now + this.config.lockMs;
      events.push(...this.advanceOrFinish(now));
      return events;
    }

    const taught = this.isTaughtPrompt();
    if (!taught) this.totalWrong += 1;
    this.wrongOnPrompt += 1;
    this.streak = 0;
    if (!taught && this.config.lives > 0) this.livesLeft -= 1;
    events.push({ type: 'wrong', entry, livesLeft: this.livesLeft });
    if (!taught && this.config.lives > 0 && this.livesLeft <= 0) {
      events.push(this.finish('lives'));
      return events;
    }
    // A wrong press shows the answer straight away: the game teaches as it goes.
    if (!this.hintShown) {
      this.hintShown = true;
      events.push({ type: 'hint', entry });
    }
    this.lockedUntil = now + this.config.wrongLockMs;
    return events;
  }

  summary(): RoundSummary {
    const clean = this.records.filter((r) => r.outcome === 'hit').map((r) => r.ms).sort((a, b) => a - b);
    const middle = Math.floor(clean.length / 2);
    const medianMs =
      clean.length === 0
        ? null
        : clean.length % 2 === 1
          ? (clean[middle] as number)
          : Math.round(((clean[middle - 1] as number) + (clean[middle] as number)) / 2);
    const rank: Record<Outcome, number> = { skipped: 2, hinted: 1, hit: 0 };
    const worstFirst = this.records.filter((record) => !record.taught).sort(
      (a, b) => rank[b.outcome] - rank[a.outcome] || b.ms - a.ms,
    );
    const slowest: PromptRecord[] = [];
    for (const record of worstFirst) {
      if (slowest.some((s) => s.entry.id === record.entry.id)) continue;
      slowest.push(record);
      if (slowest.length === 3) break;
    }
    return {
      score: this.scoreTotal,
      hits: this.records.filter((r) => r.outcome === 'hit').length,
      hinted: this.records.filter((r) => r.outcome === 'hinted' && !r.taught).length,
      skipped: this.records.filter((r) => r.outcome === 'skipped').length,
      wrong: this.totalWrong,
      bestStreak: this.bestStreak,
      medianMs,
      slowest,
      records: [...this.records],
      reason: this.overReason,
    };
  }

  private nextPrompt(now: number): Extract<RoundEvent, { type: 'prompt' }> {
    if (this.queue.length === 0) {
      if (this.config.once) {
        this.queue = [...this.entries];
      } else {
        this.fillQueue();
      }
    }
    let entry = this.queue.shift() as DeckEntry;
    // Never show the same prompt twice in a row when the deck is reshuffled.
    if (!this.config.once && entry.id === this.currentEntry?.id && this.queue.length > 0) {
      this.queue.push(entry);
      entry = this.queue.shift() as DeckEntry;
    }
    if (!this.config.once) {
      let askable = this.config.askable(entry);
      while (!askable && this.queue.length > 0) {
        entry = this.queue.shift() as DeckEntry;
        askable = this.config.askable(entry);
      }
      if (!askable) {
        this.fillQueue();
        entry = this.queue.shift() as DeckEntry;
      }
    }
    this.currentEntry = entry;
    this.shownAt = now;
    this.hintShown = false;
    this.wrongOnPrompt = 0;
    this.sequenceStep = 0;
    this.promptIndex += 1;
    return { type: 'prompt', entry, index: this.promptIndex };
  }

  private fillQueue(): void {
    const askableEntries = this.entries.filter((entry) => this.config.askable(entry));
    const order = promptOrder(askableEntries.length > 0 ? askableEntries : this.entries, this.random);
    this.queue = this.firstQueue ? warmUpFirst(order, this.config.warmUp) : order;
    this.firstQueue = false;
  }

  private advanceOrFinish(now: number): RoundEvent[] {
    if (this.config.once && this.queue.length === 0) return [this.finish('done')];
    return [this.nextPrompt(now)];
  }

  private isTaughtPrompt(): boolean {
    return this.config.teachFirst && !this.config.once && this.promptIndex === 1;
  }

  private finish(reason: 'time' | 'lives' | 'done'): RoundEvent {
    this.phase = 'over';
    this.overReason = reason;
    this.currentEntry = null;
    return { type: 'over', reason };
  }
}
