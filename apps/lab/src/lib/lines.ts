import { graphemes } from './transfer';
export interface PoemLine {
  letters: string[];
  start: number;
  part: number;
}
export function arrange(text: string, columns: number, rows: number, separate = false) {
  const lines: PoemLine[] = [];
  let start = 0,
    part = 1;
  let gap = false;
  for (const line of text.split('\n')) {
    const letters = graphemes(line);
    if (gap && letters.length) {
      part++;
      gap = false;
    }
    for (let i = 0; i < Math.max(1, letters.length); i += columns) {
      const group = letters.slice(i, i + columns);
      lines.push({ letters: group, start, part });
      start += group.join('').length;
    }
    if (!letters.length) gap = true;
    start++;
  }
  const pages: PoemLine[][] = [];
  for (const line of lines) {
    if (separate && !line.letters.length) continue;
    const previous = pages.at(-1);
    if (
      !previous ||
      previous.length === rows ||
      (separate && line.part >= 3 && previous[0].part !== line.part)
    )
      pages.push([line]);
    else previous.push(line);
  }
  return { pages, parts: part };
}
export function locate(pages: PoemLine[][], offset: number) {
  let index = 0;
  while (index + 1 < pages.length && pages[index + 1][0].start <= offset) index++;
  return index;
}
