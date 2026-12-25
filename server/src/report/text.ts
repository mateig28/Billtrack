// pdfkit draws with one font file at a time and has no fallback, while @fontsource splits each family into subsets.
// So every string is cut into runs by which subset has the glyph. Characters no subset has (emoji) are left out.
import path from 'path';

export type Face = 'sans' | 'bold' | 'display';

const DIR = path.join(__dirname, '../../assets/fonts');
const FILES: Record<Face, [string, string]> = {
  sans: ['inter-latin-400-normal.woff', 'inter-latin-ext-400-normal.woff'],
  bold: ['inter-latin-600-normal.woff', 'inter-latin-ext-600-normal.woff'],
  display: ['fraunces-latin-600-normal.woff', 'fraunces-latin-ext-600-normal.woff'],
};

export const fontPath = (file: string) => path.join(DIR, file);
export const DEFAULT_FONT = fontPath(FILES.sans[0]);

export interface TextOptions {
  size?: number;
  face?: Face;
  color: string;
  align?: 'left' | 'right' | 'center';
  /** With align right or center, `x` is the right edge or the middle. Longer text is cut with "…". */
  maxWidth?: number;
}

type Run = { font: string; text: string };

export function createWriter(doc: PDFKit.PDFDocument) {
  const covers = new Map<string, (codePoint: number) => boolean>();
  for (const [face, files] of Object.entries(FILES)) {
    files.forEach((file, i) => {
      const name = `${face}${i}`;
      doc.registerFont(name, fontPath(file));
      doc.font(name);
      // pdfkit keeps the parsed fontkit font here; it isn't in the public types.
      const parsed = (doc as unknown as { _font: { font: { hasGlyphForCodePoint(c: number): boolean } } })._font.font;
      covers.set(name, (c) => parsed.hasGlyphForCodePoint(c));
    });
  }

  function runs(text: string, face: Face): Run[] {
    const out: Run[] = [];
    for (const char of text.normalize('NFC').replace(/\s+/g, ' ')) {
      const code = char.codePointAt(0)!;
      const last = out[out.length - 1];
      // Stay in the current font while it can, so words aren't split needlessly.
      const font = last && covers.get(last.font)!(code) ? last.font : [`${face}0`, `${face}1`].find((f) => covers.get(f)!(code));
      // A dropped character shouldn't leave two spaces behind.
      if (!font || (char === ' ' && last?.text.endsWith(' '))) continue;
      if (last?.font === font) last.text += char;
      else out.push({ font, text: char });
    }
    return out;
  }

  const measure = (list: Run[], size: number) => list.reduce((w, r) => w + doc.font(r.font).fontSize(size).widthOfString(r.text), 0);
  const widthOf = (text: string, size = 10, face: Face = 'sans') => measure(runs(text, face), size);

  function fit(text: string, size: number, face: Face, maxWidth: number) {
    if (widthOf(text, size, face) <= maxWidth) return text;
    const chars = [...text];
    while (chars.length && widthOf(`${chars.join('').trimEnd()}…`, size, face) > maxWidth) chars.pop();
    return `${chars.join('').trimEnd()}…`;
  }

  /** One line of text with its top at `y`. Returns its width. */
  function line(text: string, x: number, y: number, { size = 10, face = 'sans', color, align = 'left', maxWidth }: TextOptions) {
    const list = runs(maxWidth ? fit(text, size, face, maxWidth) : text, face);
    const width = measure(list, size);
    let at = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
    for (const r of list) {
      doc.font(r.font).fontSize(size).fillColor(color).text(r.text, at, y, { lineBreak: false });
      at += doc.widthOfString(r.text);
    }
    return width;
  }

  function wrap(text: string, width: number, size: number, face: Face, maxLines: number): string[] {
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (!current || widthOf(next, size, face) <= width) current = next;
      else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    if (lines.length > maxLines) return [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1]}…`];
    return lines;
  }

  /** Wrapped text. Returns the height it took. */
  function paragraph(text: string, x: number, y: number, width: number, opts: TextOptions & { maxLines?: number; leading?: number }) {
    const { size = 10, face = 'sans', maxLines = 20, leading = 1.5 } = opts;
    const lines = wrap(text, width, size, face, maxLines);
    lines.forEach((l, i) => line(l, x, y + i * size * leading, { ...opts, maxWidth: width }));
    return lines.length * size * leading;
  }

  return { line, paragraph, widthOf, wrap };
}
