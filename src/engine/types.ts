/** Which default keymap a machine uses: macOS, or Windows and Linux (they share one). */
export type Platform = 'mac' | 'win';

/** One key pressed with a set of modifiers. `code` is a KeyboardEvent.code value. */
export interface Chord {
  kind: 'chord';
  code: string;
  meta: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
}

/** A modifier key tapped twice quickly, such as Shift Shift. */
export interface DoubleTap {
  kind: 'double';
  key: 'Shift' | 'Control';
}

/** Plain keys pressed one after another, with no modifiers held. */
export interface Sequence {
  kind: 'seq';
  codes: string[];
}

export type Binding = Chord | DoubleTap | Sequence;

export type Tier = 1 | 2 | 3;

export type Reach = 'tab' | 'app';

export interface DeckEntry {
  /** Stable id. For the IDE deck this is the IDE's own action id. */
  id: string;
  /** What the prompt shows. For the IDE deck this is the IDE's own action name. */
  name: string;
  /** One short line on what the action does. */
  blurb: string;
  group: string;
  tier: Tier;
  /** Which animation the mini editor plays on a hit. */
  effect: string;
  /** The binding shown as the answer and as the hint. */
  keys: Binding;
  /** Other bindings that also count as correct. */
  also: Binding[];
  /**
   * Where the browser hands this binding to the page: in any tab, or only in an app window
   * or fullscreen (the browser keeps a few shortcuts, such as "close tab", for itself otherwise).
   */
  reach: Reach;
}

export interface Deck {
  id: string;
  title: string;
  entries: DeckEntry[];
}
