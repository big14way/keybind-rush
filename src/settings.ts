// What booth staff can change on a machine. Kept in the browser's own storage, so a machine
// keeps its setup across restarts and never needs a network.

export interface BoothSettings {
  /** Which prompts are played: IDE shortcuts for a developer event, Arena combos for a fan event. */
  deck: 'ide' | 'arena';
  /** Which prompts are asked: every shortcut in the deck, or only one key or one modifier and a key. */
  level: 'all' | 'simple';
  /** Shown on the start screen and the board, for example "Demo Day Lagos". Empty for none. */
  eventName: string;
  seconds: number;
  /** 0 turns lives off. */
  lives: number;
  keymap: 'auto' | 'mac' | 'win';
  /** F1 to F12 can be pressed on this keyboard. */
  functionKeys: boolean;
  /** The keyboard has Delete, Home and End keys. null means: decide from the keymap. */
  navigationKeys: boolean | null;
  /** Show an fn keycap next to F-keys in hints (Mac laptops). */
  fnHint: boolean;
  mute: boolean;
  /** After a round, offer a short drill of the player's slowest prompts. */
  drill: boolean;
  /** Who set the score to beat; empty uses the house. */
  targetName: string;
  /** Score visitors are challenged to beat; 0 means no target. */
  targetScore: number;
  /** Extra words staff do not want in a callsign. */
  bannedNames: string[];
  /** Where the QR code on the result screen leads, for example a sign-up page. Empty for no code. */
  signupUrl: string;
  /** The words next to that QR code. */
  signupLabel: string;
  /**
   * The public address of this game, for the take-home card's QR code. Needed only when the booth
   * machine runs the game from its own disk or localhost, which a phone cannot open.
   */
  publicUrl: string;
  /** Action ids that staff found do not reach the game on this machine. */
  blocked: string[];
}

export const DEFAULT_SETTINGS: BoothSettings = {
  deck: 'ide',
  level: 'all',
  eventName: '',
  seconds: 60,
  lives: 3,
  keymap: 'auto',
  functionKeys: true,
  navigationKeys: null,
  fnHint: true,
  mute: false,
  drill: true,
  targetName: '',
  targetScore: 0,
  bannedNames: [],
  signupUrl: '',
  signupLabel: 'Scan to sign up',
  publicUrl: '',
  blocked: [],
};

export const LIMITS = {
  seconds: [10, 180],
  lives: [0, 9],
  eventName: 40,
  signupLabel: 40,
  targetName: 12,
  targetScore: [0, 99999],
  bannedNames: 50,
} as const;

const KEY = 'keybind-rush.settings.v1';

const clamp = (value: unknown, [min, max]: readonly [number, number], fallback: number): number => {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
};

const text = (value: unknown, limit: number, fallback: string): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : fallback;

/** Only http and https links are kept: the link ends up in a QR code that strangers scan. */
export function cleanUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

/** Turns anything (old data, hand-edited data, nothing) into valid settings. */
export function cleanSettings(input: unknown): BoothSettings {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
  return {
    deck: raw.deck === 'arena' ? 'arena' : 'ide',
    level: raw.level === 'simple' ? 'simple' : 'all',
    eventName: text(raw.eventName, LIMITS.eventName, d.eventName),
    seconds: clamp(raw.seconds, LIMITS.seconds, d.seconds),
    lives: clamp(raw.lives, LIMITS.lives, d.lives),
    keymap: raw.keymap === 'mac' || raw.keymap === 'win' ? raw.keymap : 'auto',
    functionKeys: flag(raw.functionKeys, d.functionKeys),
    navigationKeys: typeof raw.navigationKeys === 'boolean' ? raw.navigationKeys : null,
    fnHint: flag(raw.fnHint, d.fnHint),
    mute: flag(raw.mute, d.mute),
    drill: flag(raw.drill, d.drill),
    targetName: text(raw.targetName, LIMITS.targetName, d.targetName),
    targetScore: clamp(raw.targetScore, LIMITS.targetScore, d.targetScore),
    bannedNames: cleanBannedNames(raw.bannedNames),
    signupUrl: cleanUrl(raw.signupUrl),
    signupLabel: text(raw.signupLabel, LIMITS.signupLabel, d.signupLabel) || d.signupLabel,
    publicUrl: cleanUrl(raw.publicUrl),
    blocked: Array.isArray(raw.blocked) ? [...new Set(raw.blocked.filter((id): id is string => typeof id === 'string'))] : [],
  };
}

function cleanBannedNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const words: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const word = item.toUpperCase().replace(/[^A-Z]/g, '');
    if (word.length < 3 || word.length > 12 || seen.has(word)) continue;
    seen.add(word);
    words.push(word);
    if (words.length === LIMITS.bannedNames) break;
  }
  return words;
}

export function loadSettings(storage: Pick<Storage, 'getItem'> = localStorage): BoothSettings {
  try {
    return cleanSettings(JSON.parse(storage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanSettings(null);
  }
}

/** Returns what was stored, after cleaning. */
export function saveSettings(settings: BoothSettings, storage: Pick<Storage, 'setItem'> = localStorage): BoothSettings {
  const clean = cleanSettings(settings);
  try {
    storage.setItem(KEY, JSON.stringify(clean));
  } catch {
    // Storage blocked: the settings still apply until the page is closed.
  }
  return clean;
}

const SETUP_AT_KEY = 'keybind-rush.setup-at.v1';

/** When staff last saved the machine setup, in milliseconds since the epoch; 0 if never. */
export function setupSavedAt(storage: Pick<Storage, 'getItem'> = localStorage): number {
  try {
    const at = Number(storage.getItem(SETUP_AT_KEY));
    return Number.isFinite(at) && at > 0 ? at : 0;
  } catch {
    return 0;
  }
}

export function markSetupSaved(now: number, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    storage.setItem(SETUP_AT_KEY, String(now));
  } catch {
    // Storage blocked: the board keeps to the staff setting.
  }
}

export interface SessionSettings extends BoothSettings {
  /** A fixed prompt order, for tests and demos. */
  seed: number | null;
}

/**
 * The address can override stored settings for one visit, without saving anything:
 *   ?deck=ide|arena  ?level=all|simple  ?keymap=mac|win  ?seconds=60  ?lives=3  ?fkeys=0  ?nav=1  ?fn=0  ?mute=1  ?drill=0
 *   ?target=3200  ?targetname=ZED  ?seed=123
 */
export function withQuery(settings: BoothSettings, query: URLSearchParams): SessionSettings {
  const next: Record<string, unknown> = { ...settings };
  if (query.has('deck')) next.deck = query.get('deck');
  const level = query.get('level');
  if (level === 'simple' || level === 'all') next.level = level;
  if (query.has('keymap')) next.keymap = query.get('keymap');
  if (query.has('seconds')) next.seconds = query.get('seconds');
  if (query.has('lives')) next.lives = query.get('lives');
  if (query.has('fkeys')) next.functionKeys = query.get('fkeys') !== '0';
  if (query.has('nav')) next.navigationKeys = query.get('nav') === '1';
  if (query.has('fn')) next.fnHint = query.get('fn') !== '0';
  if (query.has('mute')) next.mute = query.get('mute') === '1';
  if (query.has('drill')) next.drill = query.get('drill') !== '0';
  if (query.has('target')) next.targetScore = query.get('target');
  if (query.has('targetname')) next.targetName = query.get('targetname');
  const seed = Number(query.get('seed'));
  return {
    ...cleanSettings(next),
    seed: query.has('seed') && Number.isFinite(seed) ? Math.min(2 ** 31 - 1, Math.max(0, Math.floor(seed))) : null,
  };
}

/**
 * Where the take-home card lives for a phone: next to the public copy of the game. Returns '' when
 * no address a phone could open is known.
 */
export function cardPageUrl(publicUrl: string, pageUrl: string): string {
  const local = /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/;
  for (const base of [publicUrl, pageUrl]) {
    try {
      const url = new URL('card.html', base);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && !local.test(url.host)) {
        url.search = '';
        url.hash = '';
        return url.href;
      }
    } catch {
      // Not an address: try the next one.
    }
  }
  return '';
}
