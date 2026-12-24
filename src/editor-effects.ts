export type LineMark = 'added' | 'changed' | 'removed' | 'selected' | 'current';

export interface EditorLine {
  text: string;
  mark?: LineMark;
  breakpoint?: boolean;
  caret?: boolean;
}

export interface EditorFrame {
  lines: EditorLine[];
  popup: { title: string; items: string[] } | null;
  status: string | null;
  sidebar: boolean;
}

export const BASE_LINES: readonly string[] = [
  'function greet(player) {',
  '  const name = player.name',
  "  const msg = 'gg ' + name",
  '  console.log(msg)',
  '  player.cheer()',
  '}',
];

export function baseFrame(): EditorFrame {
  return {
    lines: BASE_LINES.map((text, index) => index === 3 ? { text, caret: true } : { text }),
    popup: null,
    status: null,
    sidebar: false,
  };
}

export function effectFrame(effect: string, label: string): EditorFrame {
  const frame = baseFrame();

  switch (effect) {
    case 'duplicate':
      delete frame.lines[3]!.caret;
      frame.lines.splice(4, 0, { text: frame.lines[3]!.text, mark: 'added', caret: true });
      break;
    case 'delete-line':
      frame.lines[3]!.mark = 'removed';
      break;
    case 'comment':
      frame.lines[3]!.text = '  // console.log(msg)';
      frame.lines[3]!.mark = 'changed';
      break;
    case 'reformat':
      for (let index = 1; index <= 4; index++) frame.lines[index]!.mark = 'changed';
      break;
    case 'rename':
      frame.lines[2]!.text = "  const message = 'gg ' + name";
      frame.lines[2]!.mark = 'changed';
      frame.lines[3]!.text = '  console.log(message)';
      frame.lines[3]!.mark = 'changed';
      break;
    case 'move-up': {
      const consoleLine = frame.lines[3]!;
      frame.lines[3] = frame.lines[4]!;
      frame.lines[4] = consoleLine;
      delete frame.lines[4]!.caret;
      frame.lines[3]!.mark = 'changed';
      frame.lines[3]!.caret = true;
      break;
    }
    case 'move-down': {
      const consoleLine = frame.lines[3]!;
      frame.lines[3] = frame.lines[4]!;
      frame.lines[4] = consoleLine;
      delete frame.lines[3]!.caret;
      frame.lines[4]!.mark = 'changed';
      frame.lines[4]!.caret = true;
      break;
    }
    case 'undo':
      frame.lines[3]!.mark = 'changed';
      frame.status = 'Undone';
      break;
    case 'select-more':
      for (let index = 1; index <= 4; index++) frame.lines[index]!.mark = 'selected';
      break;
    case 'select-less':
      frame.lines[3]!.mark = 'selected';
      break;
    case 'multi-caret':
      frame.lines[2]!.mark = 'selected';
      frame.lines[2]!.caret = true;
      frame.lines[3]!.mark = 'selected';
      break;
    case 'complete':
      frame.popup = { title: label, items: ['log', 'warn', 'error'] };
      break;
    case 'jump':
      delete frame.lines[3]!.caret;
      frame.lines[2]!.mark = 'current';
      frame.lines[2]!.caret = true;
      break;
    case 'extract':
      frame.lines.splice(2, 0, { text: "  const greeting = 'gg '", mark: 'added' });
      frame.lines[3]!.text = '  const msg = greeting + name';
      frame.lines[3]!.mark = 'changed';
      break;
    case 'breakpoint':
      frame.lines[3]!.breakpoint = true;
      break;
    case 'run':
      frame.status = 'Running greet()';
      break;
    case 'debug':
      frame.lines[3]!.breakpoint = true;
      frame.lines[3]!.mark = 'current';
      frame.status = 'Paused at line 4';
      break;
    case 'step':
      delete frame.lines[3]!.caret;
      frame.lines[4]!.mark = 'current';
      frame.lines[4]!.caret = true;
      frame.status = 'Paused at line 5';
      break;
    case 'popup':
      frame.popup = { title: label, items: ['greet', 'player', 'name'] };
      break;
    case 'bulb':
      frame.popup = { title: label, items: ['msg: string'] };
      break;
    case 'terminal':
      frame.status = 'Terminal: $';
      break;
    case 'project':
      frame.sidebar = true;
      break;
  }

  return frame;
}