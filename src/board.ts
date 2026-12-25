// The second screen: today's scores in large type, who is playing now, and how many have played.
// Open it in another window of the same browser as the game and drag it to the second monitor.

import { DECKS } from './decks/index.ts';
import { entryName } from './decks/names.ts';
import { type LiveState, openLiveLink } from './live.ts';
import { boardDeck } from './board-deck.ts';
import { loadSettings, setupSavedAt } from './settings.ts';
import { dayBoard, dayOf, loadLocks, loadScores, ranked, type ScoreRow } from './store.ts';
import { hardest, loadTallies } from './tally.ts';
import { beatenBy, targetOf, withTarget } from './target.ts';
import { clear, el } from './ui/dom.ts';
import { registerOffline } from './offline.ts';

const query = new URLSearchParams(location.search);
const ROWS = Math.min(20, Math.max(3, Number(query.get('rows')) || 8));
/** How often the board re-reads storage even if no message arrived. */
const REFRESH_MS = Math.min(60_000, Math.max(1_000, (Number(query.get('refresh')) || 5) * 1000));
const LIVE_STALE_MS = 4_000;
const FLASH_MS = 6_000;
/** A prompt is named as the day's least known only once this many players have met it. */
const HARDEST_MIN_ASKED = 5;

const root = document.getElementById('board') as HTMLElement;
const link = openLiveLink();

let live: LiveState | null = null;
let liveAt = 0;
let lastRowId: string | null = null;
let lastRowAt = 0;
let signature = '';

const number = (value: number) => value.toLocaleString('en-US');

function row(score: ScoreRow, rank: number): HTMLElement {
  const fresh = score.id === lastRowId && Date.now() - lastRowAt < FLASH_MS;
  return el(
    'li',
    { class: `b-row${rank === 1 ? ' is-first' : ''}${fresh ? ' is-fresh' : ''}` },
    el('span', { class: 'b-rank' }, String(rank)),
    el('span', { class: 'b-name' }, score.name),
    el('span', { class: 'b-hits' }, `${score.hits} without a hint`),
    el('span', { class: 'b-score' }, number(score.score)),
  );
}

function render(): void {
  const now = Date.now();
  const all = loadScores();
  const settings = loadSettings();
  // One board shows one deck, because scores from different decks are not comparable: the deck
  // in the board's own address, else the one played last since staff saved the setup, else the setting.
  const deck = boardDeck(query.get('deck'), all, now, settings.deck, setupSavedAt());
  const board = dayBoard(all, now, loadLocks(), deck);
  const todays = board.rows;
  const ofDeck = all.filter((score) => score.deck === deck);
  const best = ranked(ofDeck)[0];
  const eventName = settings.eventName;
  const liveNow = live && performance.now() - liveAt < LIVE_STALE_MS ? live : null;
  const hard = hardest(loadTallies()[dayOf(now)]?.[deck], HARDEST_MIN_ASKED, 1)[0];
  const target = targetOf(settings);

  // Skip the DOM work when nothing visible changed.
  const next = JSON.stringify([todays.slice(0, ROWS).map((r) => r.id), all.length, liveNow, lastRowId, dayOf(now), board.closedAt, eventName, deck, hard, target]);
  if (next === signature) return;
  signature = next;

  const list = el('ol', { class: 'b-list' });
  // A score staff put up to beat takes one line of the list, where it ranks.
  for (const line of withTarget(todays.slice(0, target ? ROWS - 1 : ROWS), target)) {
    list.append(
      line.kind === 'target'
        ? el(
            'li',
            { class: 'b-row is-target' },
            el('span', { class: 'b-rank' }, '★'),
            el('span', { class: 'b-name' }, line.target.name),
            el('span', { class: 'b-hits' }, 'the score to beat'),
            el('span', { class: 'b-score' }, number(line.target.score)),
          )
        : row(line.row, line.place),
    );
  }
  if (todays.length === 0) list.append(el('li', { class: 'b-empty' }, 'No scores yet today. Walk up and set the first one.'));

  const stat = (value: string, label: string) =>
    el('div', { class: 'b-stat' }, el('span', { class: 'b-stat-value' }, value), el('span', { class: 'b-stat-label' }, label));

  clear(root);
  root.append(
    el(
      'header',
      { class: 'b-head' },
      el('div', { class: 'brand' }, el('span', { class: 'brand-mark' }, '⌘'), el('span', { class: 'brand-name' }, 'Keybind Rush')),
      el(
        'h1',
        {},
        eventName ? `${eventName} · today` : "Today's board",
        board.closedAt === null ? null : el('span', { class: 'b-final' }, 'Final'),
      ),
    ),
    liveNow
      ? el(
          'section',
          { class: 'b-live is-on' },
          el('span', { class: 'b-live-tag' }, 'Now playing'),
          el('span', { class: 'b-live-name' }, liveNow.name),
          el('span', { class: 'b-live-prompt' }, liveNow.prompt),
          el('span', { class: 'b-live-score' }, number(liveNow.score)),
          el('span', { class: 'b-live-time' }, `${liveNow.secondsLeft} s`),
        )
      : el('section', { class: 'b-live' }, el('span', { class: 'b-live-tag' }, 'Free now'), el('span', { class: 'b-live-prompt' }, `${settings.seconds} seconds. ${DECKS[deck].headline.join(' ')}`)),
    list,
    el(
      'footer',
      { class: 'b-foot' },
      stat(number(board.played), 'played today'),
      stat(number(ofDeck.length), 'played in all'),
      stat(best ? number(best.score) : 'none', best ? `all-time best · ${best.name}` : 'all-time best'),
      target ? stat(number(beatenBy(todays, target)), `beat ${target.name} today`) : null,
      hard
        ? el(
            'div',
            { class: 'b-stat is-name' },
            el('span', { class: 'b-stat-value' }, entryName(deck, hard.id)),
            el('span', { class: 'b-stat-label' }, `least known today · from memory ${hard.fromMemory} of ${hard.asked} times`),
          )
        : null,
    ),
  );
}

link.listen((message) => {
  if (message.type === 'live') {
    live = message.state;
    liveAt = performance.now();
  } else if (message.type === 'idle') {
    live = null;
  } else if (message.type === 'changed') {
    signature = '';
  } else {
    live = null;
    lastRowId = message.row.id;
    lastRowAt = Date.now();
  }
  render();
});

// Storage events cover a game window that cannot reach the channel; the timer covers everything else.
window.addEventListener('storage', render);
window.setInterval(render, Math.min(REFRESH_MS, 1_000));
window.setInterval(() => {
  signature = '';
  render();
}, REFRESH_MS);

render();

registerOffline();
