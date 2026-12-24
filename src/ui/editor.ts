import { baseFrame, type EditorFrame, effectFrame } from '../editor-effects.ts';
import { el } from './dom.ts';

/** The tiny code editor next to an IDE prompt. It shows what the last correct answer does. */
export interface MiniEditor {
  element: HTMLElement;
  /** Show an action's effect for a moment, then go back to the plain code. */
  play(effect: string, label: string): void;
  reset(): void;
}

const FILE_NAME = 'greet.js';
const SHOW_MS = 1_600;

export function createEditor(): MiniEditor {
  const element = el('div', { class: 'mini-editor', 'aria-hidden': 'true' });
  let timer = 0;

  const draw = (frame: EditorFrame, done: string | null): void => {
    const code = el('div', { class: 'ed-code' });
    frame.lines.forEach((line, index) => {
      code.append(
        el(
          'div',
          { class: line.mark ? `ed-line is-${line.mark}` : 'ed-line' },
          line.breakpoint ? el('span', { class: 'ed-num is-breakpoint' }, '●') : el('span', { class: 'ed-num' }, String(index + 1)),
          el('span', { class: 'ed-text' }, line.text),
          line.caret ? el('span', { class: 'ed-caret' }) : null,
        ),
      );
    });
    element.replaceChildren(
      frame.sidebar ? el('div', { class: 'ed-side' }, el('b', {}, 'src'), el('span', {}, FILE_NAME), el('span', {}, 'board.js'), el('span', {}, 'cheer.js')) : '',
      code,
      el('div', { class: done ? 'ed-tag is-done' : 'ed-tag' }, done ? `✓ ${done}` : FILE_NAME),
    );
    if (frame.popup) {
      element.append(
        el('div', { class: 'ed-popup' }, el('b', {}, frame.popup.title), ...frame.popup.items.map((item, index) => el('span', { class: index === 0 ? 'is-first' : '' }, item))),
      );
    }
    if (frame.status) element.append(el('div', { class: 'ed-status' }, frame.status));
  };

  const reset = (): void => {
    window.clearTimeout(timer);
    draw(baseFrame(), null);
  };

  reset();
  return {
    element,
    reset,
    play(effect, label) {
      window.clearTimeout(timer);
      draw(effectFrame(effect, label), label);
      timer = window.setTimeout(() => draw(baseFrame(), null), SHOW_MS);
    },
  };
}
