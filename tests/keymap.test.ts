import { describe, expect, it } from 'vitest';
import {
  keystrokeToChord,
  normaliseKeystroke,
  parseActionNames,
  parseKeymap,
  shortcutsFor,
  swapCtrlAndMeta,
  toBinding,
} from '../tools/keymap.ts';

describe('normaliseKeystroke', () => {
  it('sorts modifiers, unifies ctrl spellings and upper-cases the key', () => {
    expect(normaliseKeystroke('shift control a')).toBe('ctrl shift A');
    expect(normaliseKeystroke('ctrl TAB')).toBe('ctrl TAB');
    expect(normaliseKeystroke('alt f9')).toBe('alt F9');
    expect(normaliseKeystroke('F8')).toBe('F8');
  });

  it('rejects a modifier it does not know', () => {
    expect(() => normaliseKeystroke('hyper A')).toThrow(/Unknown modifier/);
  });
});

describe('parseKeymap', () => {
  const xml = `
    <keymap name="$default">
      <!-- <action id="Commented"><keyboard-shortcut first-keystroke="control X"/></action> -->
      <action id="One"><keyboard-shortcut first-keystroke="control alt L"/></action>
      <action id ="Spaced">
        <keyboard-shortcut first-keystroke="control alt shift T"/>
      </action>
      <action id="Two">
        <keyboard-shortcut first-keystroke="control SLASH"/>
        <keyboard-shortcut first-keystroke="control DIVIDE"/>
        <mouse-shortcut keystroke="control button1"/>
      </action>
      <action id="Gesture"><keyboard-gesture-shortcut keystroke="shift SHIFT" modifier="dblClick"/></action>
      <action id="TwoStep"><keyboard-shortcut first-keystroke="control K" second-keystroke="control C"/></action>
      <action id="Empty"/>
    </keymap>`;
  const keymap = parseKeymap(xml);

  it('reads keyboard shortcuts in order and ignores mouse shortcuts and comments', () => {
    expect(keymap.get('One')).toEqual([{ first: 'alt ctrl L' }]);
    expect(keymap.get('Two')).toEqual([{ first: 'ctrl SLASH' }, { first: 'ctrl DIVIDE' }]);
    expect(keymap.has('Commented')).toBe(false);
  });

  it('accepts a space before the equals sign, as the real file has', () => {
    expect(keymap.get('Spaced')).toEqual([{ first: 'alt ctrl shift T' }]);
  });

  it('reads gestures, two-step shortcuts and actions with no shortcut', () => {
    expect(keymap.get('Gesture')).toEqual([{ first: 'shift SHIFT', gesture: 'dblClick' }]);
    expect(keymap.get('TwoStep')).toEqual([{ first: 'ctrl K', second: 'ctrl C' }]);
    expect(keymap.get('Empty')).toEqual([]);
  });
});

describe('macOS resolution', () => {
  const defaults = parseKeymap(`
    <keymap>
      <action id="Inherited"><keyboard-shortcut first-keystroke="control shift A"/></action>
      <action id="Overridden"><keyboard-shortcut first-keystroke="shift F10"/></action>
      <action id="Gesture"><keyboard-gesture-shortcut keystroke="shift SHIFT" modifier="dblClick"/></action>
    </keymap>`);
  const mac = parseKeymap(`
    <keymap><action id="Overridden"><keyboard-shortcut first-keystroke="control R"/></action></keymap>`);

  it('swaps Ctrl and Cmd', () => {
    expect(swapCtrlAndMeta('ctrl shift A')).toBe('meta shift A');
    expect(swapCtrlAndMeta('alt meta L')).toBe('alt ctrl L');
    expect(swapCtrlAndMeta('F8')).toBe('F8');
  });

  it('swaps only the shortcuts macOS inherits; its own are used as written', () => {
    expect(shortcutsFor('Inherited', 'mac', defaults, mac)).toEqual([{ first: 'meta shift A' }]);
    expect(shortcutsFor('Overridden', 'mac', defaults, mac)).toEqual([{ first: 'ctrl R' }]);
    expect(shortcutsFor('Inherited', 'win', defaults, mac)).toEqual([{ first: 'ctrl shift A' }]);
    expect(shortcutsFor('Overridden', 'win', defaults, mac)).toEqual([{ first: 'shift F10' }]);
  });

  it('leaves gestures alone', () => {
    expect(shortcutsFor('Gesture', 'mac', defaults, mac)).toEqual([{ first: 'shift SHIFT', gesture: 'dblClick' }]);
  });
});

describe('bindings', () => {
  it('maps Java key names to KeyboardEvent codes', () => {
    expect(keystrokeToChord('alt meta L')).toEqual({
      kind: 'chord', code: 'KeyL', meta: true, ctrl: false, alt: true, shift: false,
    });
    expect(keystrokeToChord('shift F6')?.code).toBe('F6');
    expect(keystrokeToChord('meta BACK_SPACE')?.code).toBe('Backspace');
    expect(keystrokeToChord('alt UP')?.code).toBe('ArrowUp');
    expect(keystrokeToChord('meta 1')?.code).toBe('Digit1');
    expect(keystrokeToChord('meta OPEN_BRACKET')?.code).toBe('BracketLeft');
    expect(keystrokeToChord('ctrl WHATEVER')).toBeUndefined();
  });

  it('turns Shift Shift into a double tap and refuses what the game cannot use', () => {
    expect(toBinding({ first: 'shift SHIFT', gesture: 'dblClick' })).toEqual({ kind: 'double', key: 'Shift' });
    expect(toBinding({ first: 'ctrl control', gesture: 'dblClick' })).toEqual({ kind: 'double', key: 'Control' });
    expect(toBinding({ first: 'ctrl K', second: 'ctrl C' })).toEqual({ unusable: 'two-step shortcut' });
    expect(toBinding({ first: 'ctrl control', gesture: 'hold' })).toEqual({ unusable: 'press-and-hold gesture' });
  });
});

describe('parseActionNames', () => {
  it('strips the menu mnemonic, the ellipsis and decodes escapes', () => {
    const names = parseActionNames(
      ['action.RenameElement.text=_Rename\\u2026', 'action.GotoAction.text=_Find Action\\u2026',
        'action.Refactorings.QuickListPopupAction.text=Refactor This\\u2026', 'action.X.description=ignored'].join('\n'),
    );
    expect(names.get('RenameElement')).toBe('Rename');
    expect(names.get('GotoAction')).toBe('Find Action');
    expect(names.get('Refactorings.QuickListPopupAction')).toBe('Refactor This');
    expect(names.has('X')).toBe(false);
  });
});
