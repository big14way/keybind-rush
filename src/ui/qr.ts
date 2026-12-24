import qrcode from 'qrcode-generator';

// The library writes one byte per character unless told otherwise; phones read the bytes as UTF-8.
qrcode.stringToBytes = (text: string) => [...new TextEncoder().encode(text)];

/**
 * The squares of a QR code for the given text: true is a dark square. Error correction level M,
 * which still reads with about a seventh of the code covered or damaged.
 */
export function qrMatrix(text: string): boolean[][] {
  const code = qrcode(0, 'M');
  code.addData(text, 'Byte');
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => code.isDark(row, column)));
}

/** The SVG path for the dark squares, one unit per square, shifted by the quiet zone. */
export function qrPath(matrix: readonly (readonly boolean[])[], quiet: number): string {
  let path = '';
  matrix.forEach((row, y) => {
    // Runs of dark squares in a row become one rectangle, which keeps the markup small.
    let start = -1;
    for (let x = 0; x <= row.length; x++) {
      const dark = x < row.length && row[x];
      if (dark && start < 0) start = x;
      if (!dark && start >= 0) {
        path += `M${start + quiet} ${y + quiet}h${x - start}v1h${-(x - start)}z`;
        start = -1;
      }
    }
  });
  return path;
}

/** A QR code as an SVG element: dark on white, with the four-square quiet zone scanners expect. */
export function qrSvg(text: string, label: string): SVGSVGElement {
  const quiet = 4;
  const matrix = qrMatrix(text);
  const size = matrix.length + quiet * 2;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.classList.add('qr');
  const background = document.createElementNS(ns, 'rect');
  background.setAttribute('width', String(size));
  background.setAttribute('height', String(size));
  background.setAttribute('fill', '#fff');
  const squares = document.createElementNS(ns, 'path');
  squares.setAttribute('d', qrPath(matrix, quiet));
  squares.setAttribute('fill', '#000');
  svg.append(background, squares);
  return svg;
}
