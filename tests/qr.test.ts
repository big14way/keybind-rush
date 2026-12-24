import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { qrMatrix, qrPath } from '../src/ui/qr.ts';

/** Paints the squares the way the page does (white quiet zone, dark squares) and reads them back. */
function scan(matrix: boolean[][], scale = 4, quiet = 4): string | null {
  const side = (matrix.length + quiet * 2) * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const at = (((y + quiet) * scale + dy) * side + (x + quiet) * scale + dx) * 4;
          pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
        }
      }
    }),
  );
  return jsQR(pixels, side, side)?.data ?? null;
}

describe('QR codes', () => {
  it('reads back as the same text with a separate QR reader', () => {
    for (const text of [
      'https://example.com/join',
      'https://example.com/card.html#v1.mac.ide.1284.BOLD-MANGO.ReformatCode.%24Undo.Refactorings%2EQuickListPopupAction',
      'Ünïcödé and spaces',
    ]) {
      expect(scan(qrMatrix(text))).toBe(text);
    }
  });

  it('is square and grows with the text', () => {
    const short = qrMatrix('a');
    const long = qrMatrix('a'.repeat(300));
    expect(short.every((row) => row.length === short.length)).toBe(true);
    expect(long.length).toBeGreaterThan(short.length);
  });

  it('draws one rectangle per run of dark squares', () => {
    expect(qrPath([[true, true, false, true]], 0)).toBe('M0 0h2v1h-2zM3 0h1v1h-1z');
    expect(qrPath([[false], [true]], 4)).toBe('M4 5h1v1h-1z');
    expect(qrPath([[false, false]], 0)).toBe('');
  });
});
