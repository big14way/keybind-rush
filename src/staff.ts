// The staff page: set up a machine, close the day's board, take the scores home, and check
// which shortcuts actually reach the game on this keyboard and browser.

import { DECKS } from './decks/index.ts';
import { typable } from './engine/layout.ts';
import { askBrowser, deckCode, keyLayout, layoutCertain, layoutLabel, notePress } from './keys.ts';
import { attemptMatches, InputReader } from './engine/input.ts';
import type { DeckEntry, Platform } from './engine/types.ts';
import { openLiveLink } from './live.ts';
import { detectPlatform, keyboardLock, playable } from './platform.ts';
import { type BoothSettings, cardPageUrl, LIMITS, loadSettings, markSetupSaved, saveSettings } from './settings.ts';
import { entryName } from './decks/names.ts';
import { drillLine, drillStats } from './drill-stats.ts';
import { dayBoard, dayOf, loadLocks, loadScores, replaceScores, setLock, toCsv, today } from './store.ts';
import { dropDay, hardest, loadTallies, saveTallies, tallyCsv } from './tally.ts';
import { clear, el } from './ui/dom.ts';
import { keycaps } from './ui/labels.ts';
import { registerOffline } from './offline.ts';

const root = document.getElementById('staff') as HTMLElement;
const link = openLiveLink();
let settings = loadSettings();
let note = '';
let check: KeyCheck | null = null;

const platformOf = (s: BoothSettings): Platform =>
  s.keymap === 'auto' ? detectPlatform(navigator.userAgent, navigator.platform) : s.keymap;

function changed(message: string): void {
  note = message;
  link.send({ type: 'changed' });
  render();
}

// Small form helpers ----------------------------------------------------------------------------

function field(label: string, hint: string, control: HTMLElement): HTMLElement {
  return el('label', { class: 's-field' }, el('span', { class: 's-label' }, label), control, el('span', { class: 's-hint' }, hint));
}

function input(type: string, value: string, attrs: Record<string, string> = {}): HTMLInputElement {
  const node = el('input', { type, value, ...attrs }) as HTMLInputElement;
  return node;
}

function select(value: string, options: [string, string][]): HTMLSelectElement {
  const node = el('select', {}) as HTMLSelectElement;
  for (const [key, text] of options) {
    const option = el('option', { value: key }, text) as HTMLOptionElement;
    option.selected = key === value;
    node.append(option);
  }
  return node;
}

function button(text: string, kind: 'main' | 'plain' | 'danger', onClick: () => void): HTMLButtonElement {
  const node = el('button', { type: 'button', class: `s-button is-${kind}` }, text) as HTMLButtonElement;
  node.addEventListener('click', onClick);
  return node;
}

/** A button that needs a second click within four seconds, for things that cannot be undone. */
function twice(text: string, onConfirm: () => void): HTMLButtonElement {
  let armed = 0;
  const node = button(text, 'danger', () => {
    if (armed) {
      window.clearTimeout(armed);
      onConfirm();
      return;
    }
    node.textContent = 'Click again to confirm';
    armed = window.setTimeout(() => {
      armed = 0;
      node.textContent = text;
    }, 4000);
  });
  return node;
}

// Sections --------------------------------------------------------------------------------------

function setupSection(): HTMLElement {
  const deck = select(settings.deck, [
    ['ide', DECKS.ide.title],
    ['arena', DECKS.arena.title],
  ]);
  const level = select(settings.level, [
    ['all', 'Every shortcut in the deck'],
    ['simple', 'Two keys at most'],
  ]);
  const eventName = input('text', settings.eventName, { maxlength: String(LIMITS.eventName), placeholder: 'Shown on the start screen and the board' });
  const seconds = input('number', String(settings.seconds), { min: String(LIMITS.seconds[0]), max: String(LIMITS.seconds[1]) });
  const lives = input('number', String(settings.lives), { min: String(LIMITS.lives[0]), max: String(LIMITS.lives[1]) });
  const keymap = select(settings.keymap, [
    ['auto', `Match this machine (${platformOf({ ...settings, keymap: 'auto' }) === 'mac' ? 'macOS' : 'Windows / Linux'})`],
    ['mac', 'macOS'],
    ['win', 'Windows / Linux'],
  ]);
  const functionKeys = select(settings.functionKeys ? 'yes' : 'no', [
    ['yes', 'Yes, include F-key shortcuts'],
    ['no', 'No, leave them out'],
  ]);
  const navigationKeys = select(settings.navigationKeys === null ? 'auto' : settings.navigationKeys ? 'yes' : 'no', [
    ['auto', 'Decide from the keymap'],
    ['yes', 'Yes, this keyboard has them'],
    ['no', 'No'],
  ]);
  const fnHint = select(settings.fnHint ? 'yes' : 'no', [
    ['yes', 'Show an fn key next to F-keys (Mac laptops)'],
    ['no', 'Do not show it'],
  ]);
  const mute = select(settings.mute ? 'yes' : 'no', [
    ['no', 'Sound on'],
    ['yes', 'Sound off'],
  ]);
  const drill = select(settings.drill ? 'yes' : 'no', [
    ['yes', 'Offer it on the result screen'],
    ['no', 'No drill'],
  ]);
  const targetScore = input('number', String(settings.targetScore), { min: String(LIMITS.targetScore[0]), max: String(LIMITS.targetScore[1]) });
  const targetName = input('text', settings.targetName, { maxlength: String(LIMITS.targetName), placeholder: 'Empty shows "The house"' });
  const bannedNames = input('text', settings.bannedNames.join(', '), { placeholder: 'Words separated by commas' });
  const signupUrl = input('url', settings.signupUrl, { placeholder: 'https://… (leave empty for no QR code)' });
  const signupLabel = input('text', settings.signupLabel, { maxlength: String(LIMITS.signupLabel) });
  const publicUrl = input('url', settings.publicUrl, { placeholder: 'https://… (only if this machine runs the game locally)' });
  const cardAt = cardPageUrl(settings.publicUrl, location.href);

  const save = button('Save', 'main', () => {
    const typedUrl = signupUrl.value.trim();
    // The board goes by this setup from now on, not by a round played on another deck before it.
    markSetupSaved(Date.now());
    settings = saveSettings({
      ...settings,
      deck: deck.value as BoothSettings['deck'],
      level: level.value as BoothSettings['level'],
      eventName: eventName.value,
      seconds: Number(seconds.value),
      lives: Number(lives.value),
      keymap: keymap.value as BoothSettings['keymap'],
      functionKeys: functionKeys.value === 'yes',
      navigationKeys: navigationKeys.value === 'auto' ? null : navigationKeys.value === 'yes',
      fnHint: fnHint.value === 'yes',
      mute: mute.value === 'yes',
      drill: drill.value === 'yes',
      targetScore: Number(targetScore.value),
      targetName: targetName.value,
      bannedNames: bannedNames.value.split(/[,\s]+/),
      signupUrl: typedUrl,
      signupLabel: signupLabel.value,
      publicUrl: publicUrl.value,
    });
    changed(
      typedUrl !== '' && settings.signupUrl === ''
        ? 'Saved, but the sign-up link was not a web address starting with https:// or http://, so it was left out.'
        : 'Saved. The game uses the new setup from its next start screen.',
    );
  });

  return el(
    'section',
    { class: 's-card' },
    el('h2', {}, 'Machine setup'),
    el(
      'div',
      { class: 's-grid' },
      field('Deck', 'Each deck has its own board.', deck),
      field('Level', 'Two keys at most suits a general crowd. Both levels share one board, so pick before the day starts.', level),
      field('Event name', 'Optional.', eventName),
      field('Round length, seconds', `${LIMITS.seconds[0]} to ${LIMITS.seconds[1]}.`, seconds),
      field('Lives', '0 turns lives off: a wrong press then only shows the answer.', lives),
      field('Keymap', 'Which shortcuts are asked for.', keymap),
      field('F1 to F12 can be pressed', 'Turn off for keyboards without them.', functionKeys),
      field('Delete, Home and End keys', 'Most laptops have none.', navigationKeys),
      field('fn hint', 'Only matters on the macOS keymap.', fnHint),
      field('Sound', '', mute),
      field('Drill after the round', "The player's three slowest prompts again, once each, with no score.", drill),
      field('Score to beat', '0 for none. Shown on the start screen, the result and the board.', targetScore),
      field('Whose score it is', 'A guest, a team member, anyone at your event.', targetName),
      field(
        'Words not allowed in a callsign',
        `Rude names are already swapped for a random callsign. Add up to ${LIMITS.bannedNames} words of your own, 3 to 12 letters each.`,
        bannedNames,
      ),
      field('Sign-up link', 'Shown as a QR code on the result screen.', signupUrl),
      field('Words next to the QR code', '', signupLabel),
      field(
        'Public address of the game',
        cardAt
          ? `The take-home card's QR code opens ${cardAt}`
          : 'Not set, and this machine runs the game locally, so no take-home card QR code is shown.',
        publicUrl,
      ),
    ),
    el(
      'p',
      { class: 's-hint' },
      keyboardLock()
        ? 'This browser can lock the keyboard in fullscreen: press Fullscreen on the start screen and a stray "close tab" reaches the game instead of closing it. Hold Esc to leave fullscreen.'
        : 'This browser cannot lock the keyboard, so "close tab" still works in fullscreen; the game asks before closing during a round. Chrome and Edge can lock it.',
    ),
    el('div', { class: 's-actions' }, save),
  );
}

function scoresSection(): HTMLElement {
  const now = Date.now();
  const all = loadScores();
  const board = dayBoard(all, now, loadLocks(), settings.deck);
  const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const download = button('Download all scores (CSV)', 'plain', () => {
    const url = URL.createObjectURL(new Blob([toCsv(loadScores())], { type: 'text/csv' }));
    const anchor = el('a', { href: url, download: `keybind-rush-scores-${dayOf(Date.now())}.csv` }) as HTMLAnchorElement;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    note = `Downloaded ${all.length} ${all.length === 1 ? 'score' : 'scores'}.`;
    render();
  });

  const tallies = loadTallies();
  const hard = hardest(tallies[dayOf(now)]?.[settings.deck], 3, 5);
  const downloadCounts = button('Download prompt counts (CSV)', 'plain', () => {
    const url = URL.createObjectURL(new Blob([tallyCsv(loadTallies(), entryName)], { type: 'text/csv' }));
    const anchor = el('a', { href: url, download: `keybind-rush-prompts-${dayOf(Date.now())}.csv` }) as HTMLAnchorElement;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    note = 'Downloaded the prompt counts.';
    render();
  });

  const lock =
    board.closedAt === null
      ? button("Close today's board", 'plain', () => {
          setLock(Date.now(), true);
          changed("Today's board is closed. People can still play; the ranking no longer changes.");
        })
      : button("Reopen today's board", 'plain', () => {
          setLock(Date.now(), false);
          changed("Today's board is open again. Runs played while it was closed now count.");
        });

  const clearToday = twice("Delete today's scores", () => {
    const day = dayOf(Date.now());
    replaceScores(loadScores().filter((row) => dayOf(row.at) !== day));
    saveTallies(dropDay(loadTallies(), day));
    changed("Today's scores and prompt counts are deleted.");
  });
  const clearAll = twice('Delete all scores', () => {
    replaceScores([]);
    saveTallies({});
    changed('All scores and prompt counts are deleted.');
  });

  const leader = board.rows[0];
  return el(
    'section',
    { class: 's-card' },
    el('h2', {}, 'Scores'),
    el(
      'p',
      { class: 's-facts' },
      `${board.played} played today on this deck · ${all.length} stored in all, every deck · `,
      leader ? `today's best: ${leader.name}, ${leader.score}` : 'no score yet today',
      board.closedAt === null ? '' : ` · board closed at ${time(board.closedAt)}`,
    ),
    // What the day's drills show, counted from this machine's own rounds.
    settings.drill ? el('p', { class: 's-facts' }, `Drill, today, every deck: ${drillLine(drillStats(today(all, now)))}`) : null,
    hard.length === 0
      ? null
      : el(
          'p',
          { class: 's-facts' },
          'Least known today on this deck (met at least 3 times): ',
          hard.map((row) => `${entryName(settings.deck, row.id)}, from memory ${row.fromMemory} of ${row.asked}`).join(' · '),
        ),
    el('div', { class: 's-actions' }, download, downloadCounts, lock, clearToday, clearAll),
    el('p', { class: 's-hint' }, `Scores stay in this browser on this machine. ${today(all, now).length === 0 ? '' : 'Download them before deleting.'}`),
  );
}

// Keyboard check --------------------------------------------------------------------------------

interface KeyCheck {
  entries: DeckEntry[];
  index: number;
  arrived: Set<string>;
  missing: Set<string>;
  reader: InputReader;
}

function entriesOnThisKeymap(): DeckEntry[] {
  const platform = platformOf(settings);
  // Everything a browser tab can get on this keymap; the keyboard switches above still apply.
  return playable(DECKS[settings.deck].entries[platform], 'tab', {
    functionKeys: settings.functionKeys,
    navigationKeys: settings.navigationKeys ?? platform === 'win',
  });
}

function entriesToCheck(): DeckEntry[] {
  return entriesOnThisKeymap().filter((entry) => typable(entry.keys, keyLayout()));
}

/** What the page knows about this machine's keyboard layout, for staff. */
function layoutLine(): string {
  const label = layoutLabel();
  if (!layoutCertain()) {
    return 'Keyboard layout: not known yet. Shortcuts on punctuation keys wait until a few letters have been pressed on this machine; a round or this check does it.';
  }
  if (label === 'US') return 'Keyboard layout: US.';
  const leftOut = entriesOnThisKeymap().length - entriesToCheck().length;
  return (
    `Keyboard layout: ${label === 'other' ? 'not US' : label}. Answers go by the letter printed on each key.` +
    (leftOut > 0 ? ` ${leftOut} shortcuts on punctuation keys are left out on this keyboard.` : '')
  );
}

function caps(entry: DeckEntry): HTMLElement {
  const row = el('span', { class: 'caps' });
  keycaps(entry.keys, platformOf(settings)).forEach((cap, index) => {
    if (index > 0) row.append(el('span', { class: 'caps-join' }, entry.keys.kind === 'chord' ? '+' : 'then'));
    row.append(el('kbd', { class: 'cap' }, cap.label, cap.name ? el('small', {}, cap.name) : null));
  });
  return row;
}

function finishCheck(): void {
  if (!check) return;
  const tested = new Set([...check.arrived, ...check.missing]);
  // Keep earlier findings for shortcuts that were not tested this time.
  const blocked = [...settings.blocked.filter((id) => !tested.has(id)), ...check.missing];
  settings = saveSettings({ ...settings, blocked });
  const { arrived, missing } = check;
  check = null;
  changed(
    `Keyboard check done: ${arrived.size} arrived, ${missing.size} did not. ` +
      (missing.size === 0 ? 'Nothing is left out.' : 'The ones that did not arrive are left out of rounds on this machine.'),
  );
}

function checkSection(): HTMLElement {
  const total = entriesToCheck().length;
  const names = new Map(DECKS.ide.entries[platformOf(settings)].map((entry) => [entry.id, entry.name]));

  if (!check && settings.deck !== 'ide') {
    return el(
      'section',
      { class: 's-card' },
      el('h2', {}, 'Keyboard check'),
      el('p', { class: 's-facts' }, 'Not needed for this deck: it uses single keys, which no browser or system keeps for itself.'),
    );
  }

  if (!check) {
    const start = button('Start the keyboard check', 'main', () => {
      check = { entries: entriesToCheck(), index: 0, arrived: new Set(), missing: new Set(), reader: new InputReader() };
      note = '';
      render();
    });
    const reset = button('Put every shortcut back', 'plain', () => {
      settings = saveSettings({ ...settings, blocked: [] });
      changed('Every shortcut is back in the rounds.');
    });
    return el(
      'section',
      { class: 's-card' },
      el('h2', {}, 'Keyboard check'),
      el(
        'p',
        { class: 's-facts' },
        `Press each of the ${total} shortcuts once. Any that the browser, the system or another program takes before the game sees it is left out of rounds on this machine. It takes about two minutes.`,
      ),
      el('p', { class: 's-hint' }, layoutLine()),
      settings.blocked.length === 0
        ? el('p', { class: 's-hint' }, 'No shortcut is left out on this machine.')
        : el('p', { class: 's-hint' }, `Left out now (${settings.blocked.length}): ${settings.blocked.map((id) => names.get(id) ?? id).join(', ')}.`),
      el('div', { class: 's-actions' }, start, settings.blocked.length > 0 ? reset : null),
    );
  }

  const entry = check.entries[check.index];
  if (!entry) return el('section', { class: 's-card' });
  return el(
    'section',
    { class: 's-card s-check' },
    el('h2', {}, `Keyboard check · ${check.index + 1} of ${check.entries.length}`),
    el('p', { class: 's-check-name' }, entry.name),
    caps(entry),
    el(
      'p',
      { class: 's-hint' },
      'Press the shortcut. If nothing happens here when you press it, press Space to mark it as not arriving. Backspace goes back one. Esc stops and saves what was checked.',
    ),
    el('p', { class: 's-facts' }, `${check.arrived.size} arrived · ${check.missing.size} did not`),
  );
}

function onCheckKey(event: KeyboardEvent): void {
  if (!check) return;
  event.preventDefault();
  event.stopPropagation();
  const entry = check.entries[check.index];
  if (!entry) return;
  const plain = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
  const step = (result: 'arrived' | 'missing') => {
    check?.arrived.delete(entry.id);
    check?.missing.delete(entry.id);
    check?.[result].add(entry.id);
    if (check) check.index += 1;
    if (check && check.index >= check.entries.length) finishCheck();
    else render();
  };

  if (plain && event.code === 'Escape' && !attemptMatches({ kind: 'chord', code: 'Escape', meta: false, ctrl: false, alt: false, shift: false }, entry)) {
    finishCheck();
    return;
  }
  if (plain && event.code === 'Space') return step('missing');
  if (plain && event.code === 'Backspace') {
    check.index = Math.max(0, check.index - 1);
    render();
    return;
  }
  notePress(event);
  // The key printed with the letter counts, and so does the key in its US position.
  const code = entry.keys.kind === 'chord' && entry.keys.code === event.code ? event.code : deckCode(event.code);
  const attempt = check.reader.feed(
    { code, key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, repeat: event.repeat },
    performance.now(),
  );
  if (attempt && attemptMatches(attempt, entry)) step('arrived');
}

window.addEventListener('keydown', onCheckKey, { capture: true });
window.addEventListener('keyup', (event) => check && event.preventDefault(), { capture: true });
// Closing the tab by accident in the middle of the check should ask first.
window.addEventListener('beforeunload', (event) => {
  if (check) event.preventDefault();
});

// Page ------------------------------------------------------------------------------------------

function render(): void {
  clear(root);
  root.append(
    el(
      'header',
      { class: 's-head' },
      el('div', { class: 'brand' }, el('span', { class: 'brand-mark' }, '⌘'), el('span', { class: 'brand-name' }, 'Keybind Rush · staff')),
      el('nav', { class: 's-nav' }, el('a', { href: './' }, 'Game'), el('a', { href: './board.html', target: '_blank', rel: 'noopener' }, 'Board (new window)')),
    ),
  );
  if (note) root.append(el('p', { class: 's-note', role: 'status' }, note));
  if (check) root.append(checkSection());
  else root.append(setupSection(), scoresSection(), checkSection());
}

link.listen((message) => {
  // A round finished in the game window: refresh the counts, unless staff are typing or checking keys.
  if (message.type === 'score' && !check && !(document.activeElement instanceof HTMLInputElement)) render();
});

render();
// Where the browser can say what the keys type, show it once it has answered.
void askBrowser().then(() => {
  if (!check && !(document.activeElement instanceof HTMLInputElement)) render();
});

registerOffline();
