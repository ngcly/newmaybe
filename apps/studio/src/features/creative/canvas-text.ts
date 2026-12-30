const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
export const chars = (text: string) => Array.from(segmenter.segment(text), (x) => x.segment);
export function fitHeading(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  preferredSize: number,
  minimumSize: number,
) {
  let size = preferredSize;
  do {
    ctx.font = 'normal ' + size + 'px "Noto Serif SC", "Songti SC", serif';
    if (ctx.measureText(text).width <= maxWidth)
      return { text, adjusted: size < preferredSize, truncated: false };
    size--;
  } while (size >= minimumSize);
  return { text: fitEllipsis(ctx, text, maxWidth), adjusted: true, truncated: true };
}
function fitEllipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  let line = '';
  for (const { segment } of segmenter.segment(text)) {
    if (ctx.measureText(line + segment + '…').width > maxWidth) break;
    line += segment;
  }
  return line + '…';
}
const endMark = /^[，。、：；？！）》」】’”％,.:;!?)]/;
const openMark = /[《（「【“‘(]$/;
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const rows: string[] = [];
  for (const line of text.split('\n')) {
    let row: string[] = [];
    for (const { segment } of segmenter.segment(line)) {
      if (row.length && ctx.measureText(row.join('') + segment).width > width) {
        let at = row.length;
        while (at > 1 && (openMark.test(row[at - 1]) || endMark.test(row[at] ?? segment))) at--;
        rows.push(row.slice(0, at).join(''));
        row = row.slice(at);
      }
      row.push(segment);
    }
    rows.push(row.join(''));
  }
  return rows;
}
// Prefer stanza breaks. Blank lines become the gutter between images.
export function splitPages(lines: string[], capacity: number) {
  const pages: string[][] = [];
  for (let at = 0; at < lines.length;) {
    let end = Math.min(at + capacity, lines.length);
    if (end < lines.length) {
      for (let i = end; i > at; i--)
        if (!lines[i].trim()) {
          end = i;
          break;
        }
    }
    pages.push(lines.slice(at, end));
    at = end;
    while (at < lines.length && !lines[at].trim()) at++;
  }
  return pages;
}
