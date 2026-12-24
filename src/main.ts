import { DECKS } from './decks/index.ts';
import { type Attempt, InputReader, sameBinding } from './engine/input.ts';
import { type PromptRecord, Round, type RoundEvent, type RoundSummary } from './engine/round.ts';
import { typable } from './engine/layout.ts';
import { simpleOnly } from './engine/simple.ts';
import type { Binding, DeckEntry, Platform, Reach } from './engine/types.ts';
import { openLiveLink } from './live.ts';
import { detectPlatform, isLinux, keyboardLock, playable, takenByLinux } from './platform.ts';
import { practiceEntries } from './practice.ts';
import { rankFor } from './rank.ts';
import { encodeCard } from './card-link.ts';
import { pickChoices } from './choices.ts';
import { cardPageUrl, loadSettings, withQuery } from './settings.ts';
import { dayBoard, dayOf, loadLocks, loadScores, saveScore, setDrill, type ScoreRow } from './store.ts';
import { addRound, loadTallies, saveTallies } from './tally.ts';
import { NAME_LIMIT, safeName } from './callsign.ts';
import { startLine, targetLine, targetOf, withTarget } from './target.ts';
import { clear, el } from './ui/dom.ts';
import { createEditor, type MiniEditor } from './ui/editor.ts';
import { askableNow, askBrowser, deckCode, keyFor, keyLayout, notePress, onLayoutChange } from './keys.ts';
import { createKeyboard, type OnScreenKeyboard } from './ui/keyboard.ts';
import { type Keycap, keycaps } from './ui/labels.ts';
import { qrSvg } from './ui/qr.ts';
import { createSound } from './ui/sound.ts';
import { registerOffline } from './offline.ts';

// ---------------------------------------------------------------------------------------------
// Settings: what staff saved on this machine (see staff.html), with overrides from the address.
// ---------------------------------------------------------------------------------------------

const query = new URLSearchParams(location.search);
// A phone or tablet has no keyboard to press, so answers are tapped. ?touch=1 or 0 forces it.
const touch = query.has('touch')
  ? query.get('touch') !== '0'
  : matchMedia('(hover: none) and (pointer: coarse)').matches;
const stored = withQuery(loadSettings(), query);
const platform: Platform =
  stored.keymap === 'auto' ? detectPlatform(navigator.userAgent, navigator.platform) : stored.keymap;

const settings = {
  ...stored,
  // Laptop keyboards, and most Mac keyboards, have no Delete/Home/End block.
  navigationKeys: stored.navigationKeys ?? platform === 'win',
  // On a Mac laptop F1 to F12 need Fn held, so the hint shows an fn keycap.
  fnHint: platform === 'mac' && stored.fnHint && !touch,
};
const blocked = new Set(settings.blocked);

const deck = DECKS[settings.deck];
const DECK_ID = deck.id;
const abilityByCode = new Map(deck.kit.map((ability) => [ability.code, ability]));
// ---------------------------------------------------------------------------------------------
// Soak test: ?soak=300 has a bot play that many rounds back to back on its own fast clock,
// through the play and result screens, and then reports what grew. Scores go to memory, never
// to this machine's real board.
// ---------------------------------------------------------------------------------------------

interface SoakSample {
  round: number;
  nodes: number;
  heapMb: number | null;
  rows: number;
}

const soak = query.has('soak')
  ? {
      rounds: Math.min(5000, Math.max(1, Math.floor(Number(query.get('soak'))) || 300)),
      done: 0,
      errors: 0,
      samples: [] as SoakSample[],
      startedAt: Date.now(),
      realMs: 0,
      playMinutes: 0,
      finished: false,
    }
  : null;
const SOAK_STEP_MS = 250;
let virtualNow = 0;
/** The time the round engine is given: the real clock, or the soak test's fast one. */
const clock = (): number => (soak ? virtualNow : performance.now());

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}
const scoreStorage = soak ? memoryStorage() : localStorage;
if (soak) window.addEventListener('error', () => (soak.errors += 1));

const RESULT_IDLE_MS = 30_000;
const NAME_IDLE_MS = 30_000;
/** A start screen nobody touches plays a short demo, then comes back. */
const DEMO_AFTER_MS = 9_000;
const DEMO_MS = 16_000;
const RESULT_GUARD_MS = 1_200;
/** A drill ends by itself when its prompts are done; this only stops one that is left alone. */
const DRILL_LIMIT_MS = 60_000;

type Screen = 'attract' | 'demo' | 'name' | 'countdown' | 'play' | 'result' | 'practice';

const app = document.getElementById('app') as HTMLElement;
app.classList.toggle('is-touch', touch);
const VERB = touch ? 'Tap' : 'Press';
const sound = createSound();
sound.muted = settings.mute;
const reader = new InputReader();
const realLink = openLiveLink();
// The soak test must not make a real board flicker.
const link = soak ? { ...realLink, send: () => undefined } : realLink;
let lastLiveSent = 0;
let keyboard: OnScreenKeyboard | null = null;

/** What stands in for the keyboard on a touch screen: four shortcuts to choose from, or a key pad. */
interface TouchPanel {
  element: HTMLElement;
  prompt(entry: DeckEntry): void;
  /** Light what to tap next; `step` is how far into a combo the player is. */
  hint(entry: DeckEntry, step: number): void;
}
let panel: TouchPanel | null = null;
let editor: MiniEditor | null = null;
let playEntries: DeckEntry[] = [];
let nameInput: HTMLInputElement | null = null;

let screen: Screen = 'attract';
let screenSince = clock();
let callsign = '';
let round: Round | null = null;
let lastSummary: RoundSummary | null = null;
/** The drill after a round: the player's slowest prompts again, once each, with no score. */
interface Drill {
  /** The saved score the drill belongs to; null for a practice opened from a take-home card. */
  rowId: string | null;
  entries: DeckEntry[];
  /** How many of them were answered from memory in the round itself; null if there was no round. */
  before: number | null;
}
/** Opened from a take-home card (?practice=...): that card's prompts, asked once each, nothing saved. */
const practice: DeckEntry[] = soak ? [] : practiceEntries(query.get('practice'), deck.entries[platform]);
/** Offered on the result screen. */
let drillOffer: Drill | null = null;
/** Being played now. */
let drill: Drill | null = null;
/** The board and codes beside the result, shown again after the drill. */
let resultSide: HTMLElement | null = null;
let countdownTimer = 0;
let wrongOnPrompt = false;
/** When the round on screen began: its first prompt is the one shown with its answer. */
let roundStartedAt = 0;
/** Staff saved something: read it at the next start screen, never in the middle of a run. */
let reloadWhenIdle = false;
/** The demo's player: when it presses next, and how far into a combo it is. */
let bot: { dueAt: number } | null = null;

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

/**
 * Fullscreen for the booth. Where the browser has Keyboard Lock (Chrome and Edge), the page also asks
 * for the keys the browser normally keeps, so a stray "close tab" reaches the game instead of closing
 * it. The lock ends by itself when fullscreen ends. It does not change which prompts are asked.
 */
async function goFullscreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    return;
  }
  await keyboardLock()?.().catch(() => undefined);
}

function reach(): Reach {
  const appWindow =
    matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  if (appWindow) return 'app';
  // Chromium hands its reserved shortcuts to a fullscreen page on Windows and Linux, not on macOS.
  if (platform === 'win' && document.fullscreenElement) return 'app';
  return 'tab';
}

const onLinux = platform === 'win' && isLinux(navigator.userAgent, navigator.platform);

/** The deck codes whose keys are lit as the hint, kept so they can move if the layout turns out different. */
let litKeys: string[] = [];

function lightKeys(codes: string[]): void {
  litKeys = codes;
  keyboard?.hint(codes.map(keyFor));
}

// The keyboard's layout became known, or turned out different: reprint the keys and move the hint.
onLayoutChange(() => {
  keyboard?.relabel(keyLayout());
  keyboard?.hint(litKeys.map(keyFor));
});
void askBrowser();

/**
 * The deck code for a pressed key: the letter printed on it. The key in the US position of the
 * answer counts as well, because that is the key the on-screen keyboard showed until the layout
 * was known.
 */
function pressedCode(code: string): string {
  const current = round?.current;
  if (current) {
    const { keys, also } = current.entry;
    const wanted = keys.kind === 'seq' ? [keys.codes[current.step]] : [keys, ...also].map((binding) => (binding.kind === 'chord' ? binding.code : ''));
    if (wanted.includes(code)) return code;
  }
  return deckCode(code);
}

/** How many prompts at the start of a round are two-key ones. */
const WARM_UP = 3;

function entriesForThisMachine(): DeckEntry[] {
  const entries = playable(deck.entries[platform], reach(), {
    functionKeys: settings.functionKeys,
    navigationKeys: settings.navigationKeys,
  })
    .filter((entry) => !blocked.has(entry.id) && !(onLinux && takenByLinux(entry)))
    // A shortcut on a punctuation key is asked only where that key is where the IDE expects it.
    .filter((entry) => typable(entry.keys, keyLayout()));
  if (settings.level !== 'simple') return entries;
  // The level staff pick for a general crowd: two keys at most. Never an empty deck.
  const simple = simpleOnly(entries);
  return simple.length > 0 ? simple : entries;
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
    if (index > 0) row.append(el('span', { class: 'caps-join' }, binding.kind === 'chord' ? '+' : 'then'));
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

/**
 * Shrinks the result block until it fits its area. Three long prompt descriptions can make it
 * taller than the screen, and a centred block that is too tall slides up under the logo.
 */
function fitResult(): void {
  const block = app.querySelector<HTMLElement>('.result');
  if (!block) return;
  block.style.removeProperty('--u');
  // An upright phone scrolls instead.
  if (matchMedia('(max-aspect-ratio: 4/5)').matches) return;
  const probe = el('div', {});
  probe.style.cssText = 'position:absolute;visibility:hidden;width:calc(var(--u) * 100)';
  block.append(probe);
  let unit = probe.getBoundingClientRect().width / 100;
  probe.remove();
  for (let pass = 0; pass < 3 && unit > 0; pass += 1) {
    const first = block.firstElementChild;
    const last = block.lastElementChild;
    if (!first || !last) return;
    const content = last.getBoundingClientRect().bottom - first.getBoundingClientRect().top;
    const area = block.clientHeight;
    if (area <= 0 || content <= area) return;
    unit = Math.max(unit * 0.7, Math.floor(unit * (area / content) * 100) / 100);
    block.style.setProperty('--u', `${unit}px`);
  }
}

function show(next: Screen): void {
  screen = next;
  if (next === 'result') requestAnimationFrame(fitResult);
  screenSince = clock();
  // The demo is the play screen with a bot at the keys, so it shares the play screen's layout.
  // The practice start is laid out like the callsign screen: one centred block.
  app.dataset.screen = next === 'demo' ? 'play' : next === 'practice' ? 'name' : next;
  sound.muted = settings.mute || next === 'demo' || soak !== null;
  bot = null;
  drill = null;
  if (next !== 'result') drillOffer = null;
  keyboard = null;
  panel = null;
  editor?.reset();
  editor = null;
  nameInput = null;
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
  // A score staff put up to beat sits in the list where it ranks, marked as theirs.
  for (const line of withTarget(rows, targetOf(settings))) {
    list.append(
      line.kind === 'target'
        ? el(
            'li',
            { class: 'is-target' },
            el('span', { class: 'board-rank' }, '★'),
            el('span', { class: 'board-name' }, line.target.name),
            el('span', { class: 'board-score' }, String(line.target.score)),
          )
        : el(
            'li',
            { class: line.row.id === highlightId ? 'is-you' : '' },
            el('span', { class: 'board-rank' }, String(line.place)),
            el('span', { class: 'board-name' }, line.row.name),
            el('span', { class: 'board-score' }, String(line.row.score)),
          ),
    );
  }
  return list;
}

function showAttract(): void {
  if (reloadWhenIdle) {
    location.reload();
    return;
  }
  show('attract');
  link.send({ type: 'idle' });
  const best = dayBoard(loadScores(scoreStorage), Date.now(), loadLocks(), DECK_ID).rows.slice(0, 5);
  const count = entriesForThisMachine().length;
  const target = targetOf(settings);
  const fullscreen = el('button', { class: 'ghost', type: 'button' }, 'Fullscreen');
  fullscreen.addEventListener('click', () => void goFullscreen());
  app.append(
    header(),
    el(
      'section',
      { class: deck.kit.length > 0 ? 'hero has-kit' : 'hero' },
      el(
        'p',
        { class: 'eyebrow' },
        `${settings.eventName ? `${settings.eventName} · ` : ''}${settings.seconds} seconds · ${count} ${deck.countLabel}`,
      ),
      el('h1', {}, deck.headline[0], el('br'), deck.headline[1]),
      el('p', { class: 'lede' }, touch ? deck.ledeTouch : deck.lede),
      deck.kit.length > 0 ? kitGrid() : null,
      target ? el('p', { class: 'target-line' }, startLine(target)) : null,
      el('p', { class: 'cta' }, touch ? 'Tap to start' : 'Press any key to start'),
    ),
    el('aside', { class: 'side' }, el('h2', {}, "Today's best"), boardList(best)),
    el(
      'footer',
      { class: 'foot' },
      el('span', {}, deck.kit.length > 0 ? 'Arena deck' : platform === 'mac' ? 'macOS keymap' : 'Windows / Linux keymap'),
      el('span', { class: 'foot-actions' }, el('a', { class: 'ghost', href: './staff.html' }, 'Staff'), touch ? null : fullscreen),
    ),
  );
}

function showName(): void {
  show('name');
  callsign = '';
  if (touch) {
    // A real text field, so the phone's own keyboard comes up when it is tapped.
    nameInput = el('input', {
      class: 'name-input',
      type: 'text',
      maxlength: String(NAME_LIMIT),
      placeholder: 'CALLSIGN',
      autocomplete: 'off',
      autocapitalize: 'characters',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'go',
      'aria-label': 'Your callsign',
    });
    nameInput.addEventListener('input', () => (screenSince = clock()));
    const start = el('button', { class: 'big-button', type: 'button' }, 'Start');
    start.addEventListener('click', startFromName);
    app.append(
      header(),
      el(
        'section',
        { class: 'hero' },
        el('p', { class: 'eyebrow' }, 'Your callsign'),
        nameInput,
        start,
        el('p', { class: 'lede' }, 'Type a name for the board, or just tap Start for a random one.'),
      ),
    );
    return;
  }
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

function startFromName(): void {
  // The name goes up on a public board. One that is empty or rude is swapped for a random callsign, without comment.
  callsign = safeName(nameInput ? nameInput.value : callsign, settings.bannedNames, randomCallsign);
  showCountdown();
}

function renderName(): void {
  const field = document.getElementById('name-field');
  if (!field) return;
  clear(field);
  field.append(callsign, el('span', { class: 'caret' }));
}

function showCountdown(): void {
  show('countdown');
  // A deck with its own kit shows it during a longer countdown: that is all the teaching there is.
  const withKit = deck.kit.length > 0;
  let left = withKit ? 5 : 3;
  const number = el('div', { class: `count${withKit ? ' is-small' : ''}` }, String(left));
  app.append(
    header(),
    el(
      'section',
      { class: 'hero' },
      el('p', { class: 'eyebrow' }, withKit ? `Ready, ${callsign}. Your kit:` : `Ready, ${callsign}`),
      withKit ? kitGrid() : null,
      number,
    ),
  );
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
  }, withKit ? 1000 : 700);
}

/** The deck's abilities and the keys they sit on. */
function kitGrid(): HTMLElement {
  const grid = el('div', { class: 'kit' });
  for (const ability of deck.kit) {
    grid.append(
      el(
        'div',
        { class: 'kit-item' },
        el('kbd', { class: 'cap' }, ability.key),
        el('span', { class: 'kit-name' }, ability.name, el('small', {}, ability.blurb)),
      ),
    );
  }
  return grid;
}

/** A sequence prompt as a row of ability names; `done` of them are already pressed. */
function comboChips(codes: readonly string[], done: number): HTMLElement {
  const row = el('span', { class: 'chips' });
  codes.forEach((code, index) => {
    if (index > 0) row.append(el('span', { class: 'chip-arrow' }, '→'));
    row.append(el('span', { class: `chip${index < done ? ' is-done' : ''}` }, abilityByCode.get(code)?.name ?? code));
  });
  return row;
}

function showPlay(demo = false, drilled: Drill | null = null): void {
  show(demo ? 'demo' : 'play');
  drill = drilled;
  keyboard = touch ? NO_KEYBOARD : createKeyboard(platform);
  keyboard.relabel(keyLayout());
  litKeys = [];
  playEntries = entriesForThisMachine();
  panel = touch ? createTouchPanel() : null;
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
  // The IDE deck gets a tiny editor that shows what each correct answer does.
  editor = deck.kit.length === 0 ? createEditor() : null;
  if (editor) {
    hud.card.classList.add('has-editor');
    hud.card.append(el('div', { class: 'prompt-text' }, hud.group, hud.name, hud.blurb), editor.element);
  } else {
    hud.card.append(hud.group, hud.name, hud.blurb);
  }
  if (drilled) {
    // A drill has no clock, score or lives to watch: only how far through it the player is.
    app.append(
      el(
        'div',
        { class: 'hud' },
        el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Drill'), hud.score),
        el('div', { class: 'demo-tag is-still' }, 'Once each · no score'),
      ),
      hud.card,
      hud.answer,
      panel ? panel.element : keyboard.element,
    );
  } else app.append(
    el(
      'div',
      { class: 'hud' },
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Time'), hud.timeText),
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Score'), hud.score),
      el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Streak'), hud.streak),
      settings.lives > 0 && !demo
        ? el('div', { class: 'hud-item' }, el('span', { class: 'hud-label' }, 'Lives'), hud.lives)
        : null,
      demo ? el('div', { class: 'demo-tag' }, touch ? 'Demo · tap to play' : 'Demo · press any key to play') : null,
    ),
    el('div', { class: 'time-bar' }, timeFill),
    hud.card,
    hud.answer,
    panel ? panel.element : keyboard.element,
  );

  reader.reset();
  wrongOnPrompt = false;
  round = drilled
    ? new Round(drilled.entries, { once: true, lives: 0, durationMs: DRILL_LIMIT_MS })
    : new Round(playEntries, {
        durationMs: demo ? DEMO_MS : settings.seconds * 1000,
        lives: demo ? 0 : settings.lives,
        seed: (demo ? null : settings.seed) ?? (Math.random() * 2 ** 31) | 0,
        // Every round opens on two-key shortcuts; the three-key ones come once the player is going.
        warmUp: WARM_UP,
        // A shortcut on a punctuation key waits until this keyboard's layout is known.
        askable: (entry) => askableNow(entry.keys),
        // A visitor's first prompt comes with its answer lit: that is the whole tutorial.
        teachFirst: !demo && !soak,
      });
  if (demo || soak) bot = { dueAt: 0 };
  renderLives();
  roundStartedAt = clock();
  handle(round.start(roundStartedAt));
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
  const board = dayBoard(saveScore(row, scoreStorage), row.at, loadLocks(), DECK_ID);
  const todays = board.rows;
  // How each prompt went, added to the day's counts: the board and the staff page show the least known.
  // The prompt shown with its answer says nothing about what the visitor knew, so it is left out.
  const outcomes = summary.records
    .filter((record) => !record.taught)
    .map((record) => ({ id: record.entry.id, outcome: record.outcome }));
  saveTallies(addRound(loadTallies(scoreStorage), dayOf(row.at), DECK_ID, outcomes), scoreStorage);
  link.send({ type: 'score', row });
  const place = todays.findIndex((r) => r.id === row.id) + 1;
  // After staff close the day's board a run is still saved, but it no longer takes a place.
  const target = targetOf(settings);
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
    codes.append(code(`${cardPage}#${fragment}`, touch ? 'Keep your three' : 'Take your three home'));
  }
  if (settings.signupUrl) codes.append(code(settings.signupUrl, settings.signupLabel));
  show('result');
  lastSummary = summary;
  sound.over();

  // A title for what the player's hands know: answers from memory only, whatever the speed.
  const rank = rankFor(DECK_ID, summary.hits, settings.seconds);
  const nextRank = rank.toNext === null ? '' : ` · ${rank.toNext} more from memory for ${rank.nextTitle}`;

  const slow = summary.slowest;
  drillOffer =
    settings.drill && !soak && slow.length > 0
      ? { rowId: row.id, entries: slow.map((record) => record.entry), before: slow.filter((record) => record.outcome === 'hit').length }
      : null;
  resultSide = el(
    'aside',
    { class: 'side' },
    el('h2', {}, "Today's best"),
    boardList(todays.slice(0, codes.childElementCount > 0 ? 3 : 8), row.id),
    codes.childElementCount > 0 ? codes : null,
  );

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
          el('h1', { class: 'result-score' }, String(summary.score), el('span', { class: `rank is-level-${rank.level}` }, rank.title)),
          el('p', { class: 'lede' }, `${callsign} · ${standing}${nextRank}`),
          target ? el('p', { class: `target-line${summary.score > target.score ? ' is-beaten' : ''}` }, targetLine(target, summary.score)) : null,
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
      nextSteps(),
    ),
    resultSide,
  );
}

const COUNT_WORD = ['none', 'one', 'two', 'three'];

/** What the player can do from a result: drill the prompts that went worst, or play again. */
function nextSteps(): HTMLElement {
  const these = drillOffer ? `these ${COUNT_WORD[drillOffer.entries.length] ?? drillOffer.entries.length}` : '';
  // After a practice there has been no round yet on this device.
  const round = drillOffer?.rowId === null ? 'play a full round' : 'play again';
  if (!touch) {
    return el('p', { class: 'cta' }, drillOffer ? `Press Space to drill ${these} · Enter to ${round}` : 'Press Enter to play again');
  }
  const again = againButton();
  if (drillOffer?.rowId === null) again.textContent = 'Play a full round';
  if (!drillOffer) return again;
  again.classList.add('is-plain');
  const start = el('button', { class: 'big-button', type: 'button' }, `Drill ${these}`);
  start.addEventListener('click', () => {
    if (clock() - screenSince >= RESULT_GUARD_MS) startDrill();
  });
  return el('div', { class: 'next-steps' }, start, again);
}

/** The first screen for someone who came from their take-home card. */
function showPractice(): void {
  show('practice');
  const count = COUNT_WORD[practice.length] ?? String(practice.length);
  const start = el('button', { class: 'big-button', type: 'button' }, 'Start');
  start.addEventListener('click', () => startPractice());
  app.append(
    header(),
    el(
      'section',
      { class: 'hero' },
      el('p', { class: 'eyebrow' }, 'From your card'),
      el('h1', {}, practice.length === 1 ? 'Your one, once more' : `Your ${count}, once each`),
      el('p', { class: 'lede' }, `${touch ? deck.ledeTouch : deck.lede} No clock, no score, and nothing is saved.`),
      touch ? start : el('p', { class: 'cta' }, 'Press Enter to start'),
    ),
  );
}

function startPractice(): void {
  if (screen !== 'practice' || practice.length === 0) return;
  callsign = '';
  showPlay(false, { rowId: null, entries: practice, before: null });
}

function startDrill(): void {
  const offer = drillOffer;
  if (!offer) return;
  showPlay(false, offer);
}

function showDrillDone(summary: RoundSummary, played: Drill): void {
  const asked = played.entries.length;
  const fromMemory = summary.records.filter((record) => record.outcome === 'hit').length;
  if (played.rowId !== null && played.before !== null) {
    setDrill(played.rowId, { asked, before: played.before, fromMemory }, scoreStorage);
  }
  show('result');
  sound.over();
  // A practice can be run again as often as the player likes.
  if (played.rowId === null) drillOffer = played;

  const learn = el('ol', { class: 'learn' });
  for (const record of summary.records) learn.append(learnRow(record));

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
          el('p', { class: 'eyebrow' }, 'Drill done'),
          el('h1', { class: 'result-score' }, `${fromMemory} of ${asked}`, el('span', { class: 'rank' }, 'from memory')),
          el(
            'p',
            { class: 'lede' },
            played.before === null ? 'Practice from your card · nothing is saved' : `${callsign} · in the round it was ${played.before} of ${asked}`,
          ),
        ),
      ),
      el('h2', {}, played.rowId === null ? 'How each one went' : 'The same prompts, straight after the round'),
      learn,
      nextSteps(),
    ),
  );
  if (resultSide && played.rowId !== null) app.append(resultSide);
}

function code(address: string, label: string): HTMLElement {
  // On the phone itself a code to scan is no use: the same address becomes a link.
  if (touch) return el('a', { class: 'big-button is-plain', href: address, target: '_blank', rel: 'noopener' }, label);
  return el('figure', { class: 'code' }, qrSvg(address, label), el('figcaption', {}, label));
}

const NO_KEYBOARD: OnScreenKeyboard = {
  element: document.createElement('div'),
  hint: () => undefined,
  press: () => undefined,
  releaseAll: () => undefined,
  relabel: () => undefined,
};

/** A tap is an answer, exactly as a key press is. */
function tap(attempt: Attempt, button?: HTMLElement): void {
  if (screen !== 'play' || !round) return;
  const events = round.attempt(attempt, clock());
  if (button && events.some((event) => event.type === 'wrong')) button.classList.add('is-wrong');
  handle(events);
}

function createTouchPanel(): TouchPanel {
  if (deck.kit.length > 0) {
    // The kit's own keys, in the order they sit on a keyboard. No ability names: those are the test.
    const pad = el('div', { class: 'pad' });
    const buttons = new Map<string, HTMLElement>();
    for (const ability of deck.kit) {
      const button = el('button', { class: ability.key.length > 1 ? 'pad-key is-wide' : 'pad-key', type: 'button' }, ability.key);
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        tap({ kind: 'chord', code: ability.code, meta: false, ctrl: false, alt: false, shift: false });
      });
      buttons.set(ability.code, button);
      pad.append(button);
    }
    const unlight = () => buttons.forEach((button) => button.classList.remove('is-hint'));
    return {
      element: pad,
      prompt: unlight,
      hint(entry, step) {
        unlight();
        if (entry.keys.kind !== 'seq') return;
        for (const code of entry.keys.codes.slice(step)) buttons.get(code)?.classList.add('is-hint');
      },
    };
  }

  const grid = el('div', { class: 'choices' });
  let options: { binding: Binding; button: HTMLElement }[] = [];
  return {
    element: grid,
    prompt(entry) {
      options = pickChoices(entry, playEntries, Math.random).map((binding) => {
        const button = el('button', { class: 'choice', type: 'button' }, capElements(binding));
        button.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          if (binding.kind !== 'seq') tap(binding, button);
        });
        return { binding, button };
      });
      grid.replaceChildren(...options.map((option) => option.button));
    },
    hint(entry) {
      for (const option of options) option.button.classList.toggle('is-hint', sameBinding(option.binding, entry.keys));
    },
  };
}

function againButton(): HTMLElement {
  const button = el('button', { class: 'big-button', type: 'button' }, 'Play again');
  button.addEventListener('click', () => {
    if (clock() - screenSince >= RESULT_GUARD_MS) showName();
  });
  return button;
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
        if (event.entry.keys.kind === 'seq') {
          // A combo: its title above, and the abilities to press as the prompt itself.
          hud.group.textContent = event.entry.name;
          hud.name.replaceChildren(comboChips(event.entry.keys.codes, 0));
          hud.name.classList.remove('is-long');
          hud.blurb.textContent = '';
        } else {
          hud.group.textContent = event.entry.group;
          hud.name.textContent = event.entry.name;
          hud.name.classList.toggle('is-long', event.entry.name.length > 24);
          hud.name.classList.toggle('is-mid', event.entry.name.length > 16 && event.entry.name.length <= 24);
          hud.blurb.textContent = event.entry.blurb;
        }
        if (drill) hud.score.textContent = `${event.index} of ${drill.entries.length}`;
        // Keep the result of the previous prompt on screen; it fades by itself.
        if (event.index === 1) answerLine('wait', touch ? deck.waitingTouch : deck.waiting);
        panel?.prompt(event.entry);
        wrongOnPrompt = false;
        lightKeys([]);
        reader.reset();
        // The demo's player is quick most of the time and now and then waits for the hint.
        if (bot) bot.dueAt = clock() + (Math.random() < 0.25 ? 2_700 : 800 + Math.random() * 700);
        break;
      case 'hint': {
        const taught = !!round?.config.teachFirst && !round.config.once && round.summary().records.length === 0 && round.current?.shownAt === roundStartedAt;
        answerLine(
          wrongOnPrompt ? 'bad' : 'note',
          wrongOnPrompt ? `Not that one. ${VERB}` : taught ? `Start here. ${VERB}` : VERB,
          capElements(event.entry.keys, 'is-hint'),
        );
        panel?.hint(event.entry, round?.current?.step ?? 0);
        lightKeys(capsFor(event.entry.keys).map((cap) => cap.code));
        sound.hint();
        break;
      }
      case 'step':
        if (event.entry.keys.kind !== 'seq') break;
        hud.name.replaceChildren(comboChips(event.entry.keys.codes, event.done));
        // With the hint showing, only the keys still to press stay lit.
        if (round?.current?.hintShown) {
          lightKeys(event.entry.keys.codes.slice(event.done));
          panel?.hint(event.entry, event.done);
        }
        sound.tick();
        break;
      case 'hit':
        if (!drill) hud.score.textContent = String(event.score);
        hud.streak.textContent = String(event.streak);
        wrongOnPrompt = false;
        if (event.record.taught && round) {
          // The shown prompt is done: say once how the rest of the round works.
          answerLine(
            'note',
            `+${event.record.points}`,
            'Now from memory.',
            `Stuck? The answer lights up after ${Math.round(round.config.hintAfterMs / 1000)} seconds.`,
          );
          pulse('is-hit');
          editor?.play(event.record.entry.effect, event.record.entry.name);
          sound.hit(event.streak);
          break;
        }
        answerLine(
          'good',
          drill ? (event.record.outcome === 'hit' ? 'From memory:' : 'Got it:') : `+${event.record.points}`,
          el('span', { class: 'answer-name' }, event.record.entry.name),
          capElements(event.record.entry.keys, 'is-small'),
          event.record.outcome === 'hit' ? seconds(event.record.ms) : 'with the hint',
        );
        pulse('is-hit');
        editor?.play(event.record.entry.effect, event.record.entry.name);
        sound.hit(event.streak);
        break;
      case 'wrong':
        hud.streak.textContent = '0';
        renderLives();
        wrongOnPrompt = true;
        // A wrong key in a combo sends the player back to its first ability.
        if (event.entry.keys.kind === 'seq') hud.name.replaceChildren(comboChips(event.entry.keys.codes, 0));
        // If the answer is already lit, say so; otherwise the hint event that follows does.
        if (round?.current?.hintShown && event.livesLeft !== 0) {
          answerLine('bad', `Not that one. ${VERB}`, capElements(event.entry.keys, 'is-hint'));
          panel?.hint(event.entry, 0);
          // A combo starts again from its first key, so every key of it is lit again.
          lightKeys(capsFor(event.entry.keys).map((cap) => cap.code));
        }
        pulse('is-wrong');
        sound.wrong();
        break;
      case 'skip':
        hud.streak.textContent = '0';
        wrongOnPrompt = false;
        answerLine('note', 'Skipped:', el('span', { class: 'answer-name' }, event.record.entry.name), capElements(event.record.entry.keys, 'is-small'));
        break;
      case 'over':
        if (screen === 'demo') showAttract();
        else if (drill && round) showDrillDone(round.summary(), drill);
        else if (round) showResult(round.summary());
        if (soak) soakRoundDone();
        return;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------------------------

function onKeyDown(event: KeyboardEvent): void {
  const now = clock();
  notePress(event);
  keyboard?.press(event.code, true);

  if (screen === 'play') {
    // During a round every key belongs to the game: nothing may scroll, print, save or search.
    event.preventDefault();
    event.stopPropagation();
    if (!round) return;
    const attempt = reader.feed(
      {
        code: pressedCode(event.code),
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

  if (screen === 'attract' || screen === 'demo') {
    if (isModifier || event.key === 'Tab' || /^F\d+$/.test(event.key)) return;
    event.preventDefault();
    showName();
    return;
  }

  if (screen === 'practice') {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      startPractice();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      showAttract();
    }
    return;
  }

  if (screen === 'name') {
    screenSince = now;
    if (event.key === 'Enter') {
      event.preventDefault();
      startFromName();
    } else if (nameInput) {
      // The text field does its own typing.
      return;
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
    if (event.key === ' ' && drillOffer) {
      event.preventDefault();
      startDrill();
    } else if (event.key === 'Enter' || event.key === ' ') {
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
  if (screen === 'attract' || screen === 'demo') showAttract();
});

// A tap or a click starts a round too: on a phone it is the only way in.
app.addEventListener('pointerdown', (event) => {
  if (screen === 'demo') showName();
  else if (screen === 'attract' && !(event.target as Element).closest('a, button')) showName();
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
// The browser's own menu has no place in the game. Shift+F10, the answer to "Run" on Windows, opens
// it when the press lands outside a round, and the open menu then swallows the next key.
window.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('resize', () => {
  if (screen === 'result') fitResult();
});

// A stray "close tab" during a round should ask first instead of losing the player's run.
window.addEventListener('beforeunload', (event) => {
  if (screen === 'play' && !soak) event.preventDefault();
});

// ---------------------------------------------------------------------------------------------
// The demo's player. It answers through the same round engine a person does.
// ---------------------------------------------------------------------------------------------

function botPlays(now: number): void {
  const current = round?.current;
  if (!bot || !round || !current || !keyboard || now < bot.dueAt) return;
  const keys = current.entry.keys;
  // The soak test's bot also gets things wrong, so the wrong-press and out-of-lives paths run too.
  if (soak && Math.random() < 0.08) {
    bot.dueAt = now + 500;
    handle(round.attempt({ kind: 'chord', code: 'F24', meta: false, ctrl: false, alt: false, shift: false }, now));
    return;
  }
  const flash = (codes: string[]) => {
    // No lit keys in the soak test: thousands of pending timers would be the test's own leak.
    if (soak) return;
    const board = keyboard;
    const pressed = codes.map(keyFor);
    pressed.forEach((code) => board?.press(code, true));
    window.setTimeout(() => pressed.forEach((code) => board?.press(code, false)), 220);
  };
  if (keys.kind === 'seq') {
    const code = keys.codes[current.step] as string;
    flash([code]);
    bot.dueAt = now + 260;
    handle(round.attempt({ kind: 'chord', code, meta: false, ctrl: false, alt: false, shift: false }, now));
  } else {
    flash(capsFor(keys).map((cap) => cap.code));
    bot.dueAt = now + 60_000;
    handle(round.attempt(keys, now));
  }
}

function soakRoundDone(): void {
  if (!soak) return;
  soak.done += 1;
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  soak.samples.push({
    round: soak.done,
    nodes: document.getElementsByTagName('*').length,
    heapMb: memory ? Math.round((memory.usedJSHeapSize / 1_048_576) * 10) / 10 : null,
    rows: loadScores(scoreStorage).length,
  });
  if (soak.done < soak.rounds) return;

  soak.finished = true;
  soak.realMs = Date.now() - soak.startedAt;
  soak.playMinutes = Math.round(virtualNow / 60_000);
  bot = null;
  const first = soak.samples[0] as SoakSample;
  const last = soak.samples[soak.samples.length - 1] as SoakSample;
  const most = (pick: (sample: SoakSample) => number | null) => Math.max(...soak.samples.map((sample) => pick(sample) ?? 0));
  const line = (label: string, value: string) => el('li', {}, el('span', { class: 'learn-name' }, label), el('span', { class: 'learn-how' }, value));
  show('result');
  app.append(
    header(),
    el(
      'section',
      { class: 'result' },
      el('p', { class: 'eyebrow' }, 'Soak test finished'),
      el('h1', {}, `${soak.done} rounds, ${soak.errors} errors`),
      el(
        'ol',
        { class: 'learn' },
        line('Play time covered', `${Math.round(virtualNow / 60_000)} minutes on the game's clock`),
        line('Real time taken', `${Math.round(soak.realMs / 1000)} s`),
        line('Elements on the result screen', `first ${first.nodes}, last ${last.nodes}, most ${most((s) => s.nodes)}`),
        line(
          'Memory in use (browser estimate)',
          first.heapMb === null ? 'not reported by this browser' : `first ${first.heapMb} MB, last ${last.heapMb} MB, most ${most((s) => s.heapMb)} MB`,
        ),
        line('Scores kept, in memory only', String(last.rows)),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------------------------

function step(): void {
  const now = clock();
  if ((screen === 'play' || screen === 'demo') && round && hud) {
    handle(round.tick(now));
    if (bot) botPlays(now);
    if ((screen === 'play' || screen === 'demo') && hud) {
      const left = round.timeLeft(now);
      hud.timeText.textContent = String(Math.ceil(left / 1000));
      hud.timeFill.style.transform = `scaleX(${left / round.config.durationMs})`;
      hud.timeFill.classList.toggle('is-low', screen === 'play' && left < 10_000);
      // Four times a second is plenty for a board people glance at.
      if (screen === 'play' && !drill && now - lastLiveSent > 250) {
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
  } else if (soak) {
    // The result screen stays up for one step, then the next round starts with no countdown.
    if (screen === 'result' && !soak.finished) showPlay();
  } else if (screen === 'result' && now - screenSince > RESULT_IDLE_MS) {
    showAttract();
  } else if ((screen === 'name' || screen === 'practice') && now - screenSince > NAME_IDLE_MS) {
    // Someone started and walked away.
    showAttract();
  } else if (screen === 'attract' && now - screenSince > DEMO_AFTER_MS && document.visibilityState === 'visible') {
    showPlay(true);
  }
}

function frame(): void {
  step();
  requestAnimationFrame(frame);
}

/**
 * The soak test does not wait for the screen: it moves its own clock a quarter of a second at a
 * time and runs as many steps as fit in a few milliseconds, so it also works in a window that is
 * behind other windows, where browsers slow drawing down.
 */
function soakLoop(): void {
  if (!soak) return;
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    const until = performance.now() + 6;
    while (!soak.finished && performance.now() < until) {
      virtualNow += SOAK_STEP_MS;
      step();
    }
    if (!soak.finished) channel.port2.postMessage(0);
  };
  channel.port2.postMessage(0);
}

// Exposed for the end-to-end tests and the soak test; not used by the game itself.
declare global {
  interface Window {
    keybindRush: {
      screen: () => Screen;
      summary: () => RoundSummary | null;
      current: () => DeckEntry | null;
      soak: () => typeof soak;
      touch: () => boolean;
      drill: () => { offered: boolean; playing: boolean };
    };
  }
}
window.keybindRush = {
  screen: () => screen,
  summary: () => lastSummary,
  current: () => round?.current?.entry ?? null,
  soak: () => soak,
  touch: () => touch,
  drill: () => ({ offered: drillOffer !== null, playing: drill !== null }),
};

if (soak) {
  callsign = 'SOAK';
  showPlay();
  soakLoop();
} else {
  if (practice.length > 0) showPractice();
  else showAttract();
  requestAnimationFrame(frame);
}

registerOffline();
