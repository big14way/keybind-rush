import { IDE_DECK } from './decks/ide.generated.ts';
import { InputReader } from './engine/input.ts';
import { type PromptRecord, Round, type RoundEvent, type RoundSummary } from './engine/round.ts';
import type { Binding, DeckEntry, Platform, Reach } from './engine/types.ts';
import { openLiveLink } from './live.ts';
import { detectPlatform, playable } from './platform.ts';
import { encodeCard } from './card-link.ts';
import { cardPageUrl, loadSettings, withQuery } from './settings.ts';
import { dayBoard, loadLocks, loadScores, saveScore, type ScoreRow } from './store.ts';
import { clear, el } from './ui/dom.ts';
import { createKeyboard, type OnScreenKeyboard } from './ui/keyboard.ts';
import { type Keycap, keycaps } from './ui/labels.ts';
import { qrSvg } from './ui/qr.ts';
import { createSound } from './ui/sound.ts';

// ---------------------------------------------------------------------------------------------
// Settings: what staff saved on this machine (see staff.html), with overrides from the address.
// ---------------------------------------------------------------------------------------------

const query = new URLSearchParams(location.search);
const stored = withQuery(loadSettings(), query);
const platform: Platform =
  stored.keymap === 'auto' ? detectPlatform(navigator.userAgent, navigator.platform) : stored.keymap;

const settings = {
  ...stored,
  // Laptop keyboards, and most Mac keyboards, have no Delete/Home/End block.
  navigationKeys: stored.navigationKeys ?? platform === 'win',
  // On a Mac laptop F1 to F12 need Fn held, so the hint shows an fn keycap.
  fnHint: platform === 'mac' && stored.fnHint,
};
const blocked = new Set(settings.blocked);

const DECK_ID = 'ide';
const RESULT_IDLE_MS = 30_000;
const RESULT_GUARD_MS = 1_200;
const NAME_LIMIT = 12;

type Screen = 'attract' | 'name' | 'countdown' | 'play' | 'result';

const app = document.getElementById('app') as HTMLElement;
const sound = createSound();
sound.muted = settings.mute;
const reader = new InputReader();
const link = openLiveLink();
let lastLiveSent = 0;
let keyboard: OnScreenKeyboard | null = null;

let screen: Screen = 'attract';
let screenSince = performance.now();
let callsign = '';
let round: Round | null = null;
let lastSummary: RoundSummary | null = null;
let countdownTimer = 0;
let wrongOnPrompt = false;
/** Staff saved something: read it at the next start screen, never in the middle of a run. */
let reloadWhenIdle = false;

// Elements of the play screen that change during a round.
let hud: {
  timeFill: HTMLElement;
  timeText: HTMLElement;
  score: HTMLElement;
  streak: HTMLElement;
  lives: HTMLElement;
  group: HTMLElement;
  name: HTMLElement;
  blurb: HTMLElement;
  answer: HTMLElement;
  card: HTMLElement;
} | null = null;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

function reach(): Reach {
  const appWindow =
    matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  if (appWindow) return 'app';
  // Chromium hands its reserved shortcuts to a fullscreen page on Windows and Linux, not on macOS.
  if (platform === 'win' && document.fullscreenElement) return 'app';
  return 'tab';
}

function entriesForThisMachine(): DeckEntry[] {
  return playable(IDE_DECK[platform], reach(), {
    functionKeys: settings.functionKeys,
    navigationKeys: settings.navigationKeys,
  }).filter((entry) => !blocked.has(entry.id));
}

function capsFor(binding: Binding): Keycap[] {
  const caps = keycaps(binding, platform);
  const functionKey = binding.kind === 'chord' && /^F\d+$/.test(binding.code);
  return settings.fnHint && functionKey ? [{ label: 'fn', code: 'Fn' }, ...caps] : caps;
}

function capElements(binding: Binding, extraClass = ''): HTMLElement {
  const caps = capsFor(binding);
  const row = el('span', { class: `caps ${extraClass}`.trim() });
  caps.forEach((cap, index) => {
    if (index > 0) row.append(el('span', { class: 'caps-join' }, binding.kind === 'double' ? 'then' : '+'));
    row.append(
      el('kbd', { class: 'cap', title: cap.name ?? cap.label }, cap.label, cap.name ? el('small', {}, cap.name) : null),
    );
  });
  return row;
}

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

const CALLSIGN_A = ['SWIFT', 'QUIET', 'LUCKY', 'BRAVE', 'SHARP', 'EAGER', 'SUNNY', 'NIMBLE', 'CALM', 'BOLD'];
const CALLSIGN_B = ['OTTER', 'FALCON', 'COMET', 'PIXEL', 'EMBER', 'LYNX', 'ROCKET', 'MANGO', 'RAVEN', 'TIGER'];
function randomCallsign(): string {
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)] ?? 'PLAYER';
  return `${pick(CALLSIGN_A)}-${pick(CALLSIGN_B)}`;
}

function show(next: Screen): void {
  screen = next;
  screenSince = performance.now();
  app.dataset.screen = next;
  keyboard = null;
  hud = null;
  window.clearInterval(countdownTimer);
  clear(app);
}

// ---------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------

function header(): HTMLElement {
  return el(
    'header',
    { class: 'brand' },
    el('span', { class: 'brand-mark' }, '⌘'),
    el('span', { class: 'brand-name' }, 'Keybind Rush'),
  );
}

function boardList(rows: ScoreRow[], highlightId?: string): HTMLElement {
  const list = el('ol', { class: 'board-list' });
  if (rows.length === 0) list.append(el('li', { class: 'board-empty' }, 'No scores yet today. Be the first.'));
  rows.forEach((row, index) => {
    list.append(
      el(
        'li',
        { class: row.id === highlightId ? 'is-you' : '' },
        el('span', { class: 'board-rank' }, String(index + 1)),
        el('span', { class: 'board-name' }, row.name),
        el('span', { class: 'board-score' }, String(row.score)),
      ),
    );
  });
  return list;
}

function showAttract(): void {
  if (reloadWhenIdle) {
    location.reload();
    return;
  }
  show('attract');
  link.send({ type: 'idle' });
  const best = dayBoard(loadScores(), Date.now(), loadLocks()).rows.slice(0, 5);
  const count = entriesForThisMachine().length;
  const fullscreen = el('button', { class: 'ghost', type: 'button' }, 'Fullscreen');
  fullscreen.addEventListener('click', () => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  });
  app.append(
    header(),
    el(
      'section',
      { class: 'hero' },
      el(
        'p',
        { class: 'eyebrow' },
        `${settings.eventName ? `${settings.eventName} · ` : ''}${settings.seconds} seconds · ${count} real IDE shortcuts`,
      ),
      el('h1', {}, 'How many shortcuts', el('br'), 'do your hands know?'),
      el(
        'p',
        { class: 'lede' },
        'An action appears. Press its shortcut. Stuck? Wait two seconds and the keys light up.',
      ),
      el('p', { class: 'cta' }, 'Press any key to start'),
    ),
    el('aside', { class: 'side' }, el('h2', {}, "Today's best"), boardList(best)),
    el(
      'footer',
      { class: 'foot' },
      el('span', {}, platform === 'mac' ? 'macOS keymap' : 'Windows / Linux keymap'),
      el('span', { class: 'foot-actions' }, el('a', { class: 'ghost', href: './staff.html' }, 'Staff'), fullscreen),
    ),
  );
}

function showName(): void {
  show('name');
  callsign = '';
  const field = el('div', { class: 'name-field', id: 'name-field' }, el('span', { class: 'caret' }));
  app.append(
    header(),
    el(
      'section',
      { class: 'hero' },
      el('p', { class: 'eyebrow' }, 'Your callsign'),
      field,
      el('p', { class: 'lede' }, 'Type a name for the board, then press Enter. Or just press Enter for a random one.'),
    ),
  );
}

function renderName(): void {
  const field = document.getElementById('name-field');
  if (!field) return;
  clear(field);
  field.append(callsign, el('span', { class: 'caret' }));
}

function showCountdown(): void {
  show('countdown');
  let left = 3;
  const number = el('div', { class: 'count' }, String(left));
  app.append(header(), el('section', { class: 'hero' }, el('p', { class: 'eyebrow' }, `Ready, ${callsign}`), number));
  sound.tick();
  countdownTimer = window.setInterval(() => {
    left -= 1;
    if (left <= 0) {
      window.clearInterval(countdownTimer);
      showPlay();
      return;
    }
    number.textContent = String(left);
    sound.tick();
  }, 700);
}

function showPlay(): void {
  show('play');
  keyboard = createKeyboard(platform);
  const timeFill = el('span', { class: 'time-fill' });
  hud = {
    timeFill,
    timeText: el('span', { class: 'hud-value' }, String(settings.seconds)),
    score: el('span', { class: 'hud-value' }, '0'),
    streak: el('span', { class: 'hud-value' }, '0'),
    lives: el('span', { class: 'hud-value lives' }),
    group: el('p', { class: 'eyebrow' }),
    name: el('h1', { class: 'prompt-name' }),
    blurb: el('p', { class: 'lede' }),
    answer: el('div', { class: 'answer' }),
    card: el('section', { class: 'prompt' }),
  };
  hud.card.append(hud.group, hud.name, hud.blurb);
  app.append(
    el(
      'div',
      { class: 'hud' },
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Time'), hud.timeText),
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Score'), hud.score),
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Streak'), hud.streak),
      settings.lives > 0
        ? el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Lives'), hud.lives)
        : null,
    ),
    el('div', { class: 'time-bar' }, timeFill),
    hud.card,
    hud.answer,
    keyboard.element,
  );

  reader.reset();
  wrongOnPrompt = false;
  round = new Round(entriesForThisMachine(), {
    durationMs: settings.seconds * 1000,
    lives: settings.lives,
    seed: settings.seed ?? (Math.random() * 2 ** 31) | 0,
  });
  renderLives();
  handle(round.start(performance.now()));
}

function showResult(summary: RoundSummary): void {
  const row: ScoreRow = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: callsign,
    score: summary.score,
    hits: summary.hits,
    hinted: summary.hinted,
    medianMs: summary.medianMs,
    bestStreak: summary.bestStreak,
    deck: DECK_ID,
    platform,
    at: Date.now(),
  };
  const board = dayBoard(saveScore(row), row.at, loadLocks());
  const todays = board.rows;
  link.send({ type: 'score', row });
  const place = todays.findIndex((r) => r.id === row.id) + 1;
  // After staff close the day's board a run is still saved, but it no longer takes a place.
  const standing = place > 0 ? `place ${place} of ${todays.length} today` : "today's board is closed, so this run is practice";

  const codes = el('div', { class: 'codes' });
  const cardPage = cardPageUrl(settings.publicUrl, location.href);
  if (cardPage && summary.slowest.length > 0) {
    const fragment = encodeCard({
      platform,
      deck: DECK_ID,
      name: callsign,
      score: summary.score,
      ids: summary.slowest.map((record) => record.entry.id),
    });
    codes.append(code(`${cardPage}#${fragment}`, 'Take your three home'));
  }
  if (settings.signupUrl) codes.append(code(settings.signupUrl, settings.signupLabel));
  show('result');
  lastSummary = summary;
  sound.over();

  const stat = (label: string, value: string) =>
    el('div', { class: 'stat' }, el('span', { class: 'stat-value' }, value), el('span', { class: 'stat-label' }, label));

  const learn = el('ol', { class: 'learn' });
  for (const record of summary.slowest) learn.append(learnRow(record));
  if (summary.slowest.length === 0) learn.append(el('li', { class: 'board-empty' }, 'No prompts answered this time.'));

  app.append(
    header(),
    el(
      'section',
      { class: 'result' },
      el(
        'div',
        { class: 'result-top' },
        el(
          'div',
          { class: 'result-main' },
          el('p', { class: 'eyebrow' }, summary.reason === 'lives' ? 'Out of lives' : "Time's up"),
          el('h1', { class: 'result-score' }, String(summary.score)),
          el('p', { class: 'lede' }, `${callsign} · ${standing}`),
        ),
        el(
          'div',
          { class: 'stats' },
          stat('shortcuts from memory', String(summary.hits)),
          stat('with the hint', String(summary.hinted)),
          stat('best streak', String(summary.bestStreak)),
          stat('median time', summary.medianMs === null ? 'n/a' : seconds(summary.medianMs)),
        ),
      ),
      el('h2', {}, 'Three to learn before you come back'),
      learn,
      el('p', { class: 'cta' }, 'Press Enter to play again'),
    ),
    el(
      'aside',
      { class: 'side' },
      el('h2', {}, "Today's best"),
      boardList(todays.slice(0, codes.childElementCount > 0 ? 3 : 8), row.id),
      codes.childElementCount > 0 ? codes : null,
    ),
  );
}

function code(address: string, label: string): HTMLElement {
  return el('figure', { class: 'code' }, qrSvg(address, label), el('figcaption', {}, label));
}

function learnRow(record: PromptRecord): HTMLElement {
  const how =
    record.outcome === 'skipped'
      ? 'not answered'
      : record.outcome === 'hinted'
        ? `needed the hint · ${seconds(record.ms)}`
        : seconds(record.ms);
  return el(
    'li',
    {},
    el('span', { class: 'learn-name' }, record.entry.name, el('small', {}, record.entry.blurb)),
    capElements(record.entry.keys),
    el('span', { class: 'learn-how' }, how),
  );
}

// ---------------------------------------------------------------------------------------------
// Round events -> screen
// ---------------------------------------------------------------------------------------------

function renderLives(): void {
  if (!hud || !round) return;
  hud.lives.textContent = '●'.repeat(Math.max(0, round.lives)) + '○'.repeat(Math.max(0, settings.lives - round.lives));
}

/** The strip under the prompt: the last result, or the lit answer once the hint is due. */
function answerLine(kind: 'good' | 'bad' | 'note' | 'wait', ...content: (Node | string)[]): void {
  if (!hud) return;
  // Each piece is its own element so the flex gap separates them.
  const parts = content.map((part) => (typeof part === 'string' ? el('span', {}, part) : part));
  hud.answer.replaceChildren(el('div', { class: `answer-line is-${kind}` }, ...parts));
}

function pulse(className: string): void {
  if (!hud) return;
  const card = hud.card;
  card.classList.remove('is-hit', 'is-wrong');
  // Reading a layout property restarts the CSS animation when the same class is added again.
  void card.offsetWidth;
  card.classList.add(className);
}

function handle(events: RoundEvent[]): void {
  for (const event of events) {
    if (!hud || !keyboard) return;
    switch (event.type) {
      case 'prompt':
        hud.group.textContent = event.entry.group;
        hud.name.textContent = event.entry.name;
        hud.name.classList.toggle('is-long', event.entry.name.length > 24);
        hud.blurb.textContent = event.entry.blurb;
        // Keep the result of the previous prompt on screen; it fades by itself.
        if (event.index === 1) answerLine('wait', 'Press the shortcut');
        wrongOnPrompt = false;
        keyboard.hint([]);
        reader.reset();
        break;
      case 'hint':
        answerLine(wrongOnPrompt ? 'bad' : 'note', wrongOnPrompt ? 'Not that one. Press' : 'Press', capElements(event.entry.keys, 'is-hint'));
        keyboard.hint(capsFor(event.entry.keys).map((cap) => cap.code));
        sound.hint();
        break;
      case 'hit':
        hud.score.textContent = String(event.score);
        hud.streak.textContent = String(event.streak);
        wrongOnPrompt = false;
        answerLine(
          'good',
          `+${event.record.points}`,
          event.record.entry.name,
          capElements(event.record.entry.keys, 'is-small'),
          event.record.outcome === 'hit' ? seconds(event.record.ms) : 'with the hint',
        );
        pulse('is-hit');
        sound.hit(event.streak);
        break;
      case 'wrong':
        hud.streak.textContent = '0';
        renderLives();
        wrongOnPrompt = true;
        // If the answer is already lit, say so; otherwise the hint event that follows does.
        if (round?.current?.hintShown && event.livesLeft !== 0) {
          answerLine('bad', 'Not that one. Press', capElements(event.entry.keys, 'is-hint'));
        }
        pulse('is-wrong');
        sound.wrong();
        break;
      case 'skip':
        hud.streak.textContent = '0';
        wrongOnPrompt = false;
        answerLine('note', 'Skipped:', event.record.entry.name, capElements(event.record.entry.keys, 'is-small'));
        break;
      case 'over':
        if (round) showResult(round.summary());
        return;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------

function onKeyDown(event: KeyboardEvent): void {
  const now = performance.now();
  keyboard?.press(event.code, true);

  if (screen === 'play') {
    // During a round every key belongs to the game: nothing may scroll, print, save or search.
    event.preventDefault();
    event.stopPropagation();
    if (!round) return;
    const attempt = reader.feed(
      {
        code: event.code,
        key: event.key,
        meta: event.metaKey,
        ctrl: event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        repeat: event.repeat,
      },
      now,
    );
    if (attempt) handle(round.attempt(attempt, now));
    return;
  }

  if (screen === 'countdown') {
    event.preventDefault();
    return;
  }

  // Outside a round, leave browser shortcuts (reload, developer tools) alone.
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
  const isModifier = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'].includes(event.key);

  if (screen === 'attract') {
    if (isModifier || event.key === 'Tab' || /^F\d+$/.test(event.key)) return;
    event.preventDefault();
    showName();
    return;
  }

  if (screen === 'name') {
    if (event.key === 'Enter') {
      event.preventDefault();
      callsign = callsign.trim() || randomCallsign();
      showCountdown();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      showAttract();
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      callsign = callsign.slice(0, -1);
      renderName();
    } else if (/^[a-zA-Z0-9 _-]$/.test(event.key) && callsign.length < NAME_LIMIT) {
      event.preventDefault();
      callsign += event.key.toUpperCase();
      renderName();
    }
    return;
  }

  if (screen === 'result') {
    if (now - screenSince < RESULT_GUARD_MS) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      showName();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      showAttract();
    }
  }
}

link.listen((message) => {
  if (message.type !== 'changed') return;
  reloadWhenIdle = true;
  if (screen === 'attract') showAttract();
});

window.addEventListener('keydown', onKeyDown, { capture: true });
window.addEventListener(
  'keyup',
  (event) => {
    if (screen === 'play') event.preventDefault();
    keyboard?.press(event.code, false);
    // macOS sends no keyup for other keys while Command is held, so release everything with it.
    if (event.key === 'Meta') keyboard?.releaseAll();
  },
  { capture: true },
);
window.addEventListener('blur', () => keyboard?.releaseAll());

// A stray "close tab" during a round should ask first instead of losing the player's run.
window.addEventListener('beforeunload', (event) => {
  if (screen === 'play') event.preventDefault();
});

// ---------------------------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------------------------

function frame(): void {
  const now = performance.now();
  if (screen === 'play' && round && hud) {
    handle(round.tick(now));
    if (screen === 'play' && hud) {
      const left = round.timeLeft(now);
      hud.timeText.textContent = String(Math.ceil(left / 1000));
      hud.timeFill.style.transform = `scaleX(${left / (settings.seconds * 1000)})`;
      hud.timeFill.classList.toggle('is-low', left < 10_000);
      // Four times a second is plenty for a board people glance at.
      if (now - lastLiveSent > 250) {
        lastLiveSent = now;
        link.send({
          type: 'live',
          state: {
            name: callsign,
            score: round.score,
            streak: Number(hud.streak.textContent) || 0,
            secondsLeft: Math.ceil(left / 1000),
            prompt: round.current?.entry.name ?? '',
          },
        });
      }
    }
  } else if (screen === 'result' && now - screenSince > RESULT_IDLE_MS) {
    showAttract();
  }
  requestAnimationFrame(frame);
}

// Exposed for the end-to-end tests and the soak test; not used by the game itself.
declare global {
  interface Window {
    keybindRush: { screen: () => Screen; summary: () => RoundSummary | null; current: () => DeckEntry | null };
  }
}
window.keybindRush = {
  screen: () => screen,
  summary: () => lastSummary,
  current: () => round?.current?.entry ?? null,
};

showAttract();
requestAnimationFrame(frame);
