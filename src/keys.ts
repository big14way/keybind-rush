// Which letter each key of this machine's keyboard types. The decks say "the key that types Z";
// a key press says "the key in this position". This file keeps the two apart: it asks the browser
// for the layout where the browser tells, learns it from real presses everywhere else, and
// remembers what it learnt so a booth machine knows its keyboard after the first visitor.
import type { Binding } from './engine/types.ts';
import {
  certain,
  cleanEvidence,
  fromLayoutMap,
  type KeyLayout,
  layoutName,
  learn,
  logicalCode,
  physicalCode,
  resolveLayout,
  typable,
} from './engine/layout.ts';

const STORAGE_KEY = 'keybind-rush.layout.v1';

function stored(): KeyLayout {
  try {
    return cleanEvidence(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return new Map();
  }
}

/**
 * A layout worked out from presses alone says nothing about punctuation keys unless it is the US
 * one, so only the letters it has seen or knows are kept.
 */
function fromEvidence(evidence: KeyLayout): KeyLayout {
  const layout = resolveLayout(evidence);
  if (layoutName(layout) === 'US') return layout;
  return new Map([...layout].filter(([, typed]) => /^[a-z]$/.test(typed)));
}

let evidence = stored();
/** True once the browser itself has said what the keys type. */
let reported = false;
let layout = fromEvidence(evidence);
const listeners = new Set<() => void>();

export function keyLayout(): KeyLayout {
  return layout;
}

export function onLayoutChange(listener: () => void): void {
  listeners.add(listener);
}

function set(next: KeyLayout): boolean {
  if (next === layout) return false;
  layout = next;
  listeners.forEach((listener) => listener());
  return true;
}

/** Every real key press is evidence. Returns true when it changed what is known. */
export function notePress(event: { code: string; key: string; altKey: boolean }): boolean {
  const press = { code: event.code, key: event.key, alt: event.altKey };
  const known = learn(evidence, press);
  if (known !== evidence) {
    evidence = known;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(evidence)));
    } catch {
      // Storage can be full or switched off; the layout is still known for this visit.
    }
  }
  return set(reported ? learn(layout, press) : fromEvidence(evidence));
}

/** Chrome and Edge can say what every key types. Other browsers cannot, and presses teach it. */
export async function askBrowser(nav: object = navigator): Promise<void> {
  const keyboard = (nav as { keyboard?: { getLayoutMap?: () => Promise<Iterable<readonly [string, string]>> } }).keyboard;
  if (typeof keyboard?.getLayoutMap !== 'function') return;
  try {
    const map = fromLayoutMap(await keyboard.getLayoutMap());
    // A layout with no Latin letters (Cyrillic, Greek) is played by position, as the IDE does.
    const latin = [...map.values()].filter((typed) => /^[a-z]$/.test(typed)).length;
    if (latin < 20) return;
    reported = true;
    set(map);
  } catch {
    // Not allowed here (an embedded page, a privacy setting): presses will teach it.
  }
}

/** True once the layout is known for sure: the browser said so, or the presses leave one answer. */
export function layoutCertain(): boolean {
  return reported || certain(evidence);
}

const NOTHING_KNOWN: KeyLayout = new Map();

/**
 * Whether a prompt may be asked on this keyboard right now. Until the layout is certain, a
 * shortcut on a punctuation key waits: that key may sit somewhere else on this keyboard.
 */
export function askableNow(binding: Binding): boolean {
  return typable(binding, layoutCertain() ? layout : NOTHING_KNOWN);
}

/** The deck code a pressed key stands for. */
export function deckCode(code: string): string {
  return logicalCode(code, layout);
}

/** The key to light up for a deck code. */
export function keyFor(code: string): string {
  return physicalCode(code, layout);
}

/** "US", "QWERTZ", "AZERTY" or "other", for the staff page. */
export function layoutLabel(): string {
  return layoutName(layout);
}
