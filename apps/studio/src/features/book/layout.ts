import type { Book, Entry } from '../../lib/book';
import { chars } from '../creative/canvas-text';

// A5 at 96 CSS pixels per inch. Page numbers do not affect available space.
export const number = (n: number) => String(n).padStart(2, '0');
export const width = 559,
  height = 793;
type Line = { text: string; from: number; to: number; indent: number; advance: number };
type Part = { rows: Line[]; font: number; from: number; to: number; continued: boolean };
type Leaf = {
  kind: '封面' | '目次' | '篇目' | '文字来处' | '留给你的一页' | '封底' | '留白';
  title: string;
  item?: Entry;
  part?: Part;
  list?: Entry[];
  note?: string;
};
export type Measure = (v: string, size: number) => number;
export type Problem = { page: number; label: string; fix?: number };
export function meter(): Measure {
  const ctx = document.createElement('canvas').getContext('2d')!;
  const family = getComputedStyle(document.body).getPropertyValue('--serif-cn');
  const cache = new Map<string, number>();
  return (v, n) => {
    const key = n + ':' + v;
    if (!cache.has(key)) {
      ctx.font = n + 'px ' + family;
      cache.set(key, ctx.measureText(v).width);
    }
    return cache.get(key)!;
  };
}
const closing = /^[，。、：；？！）》」】’”％,.:;!?)]/;
const opening = /[《（「【“‘(]$/;
export function blocks(item: Entry, b: Book, measure: Measure) {
  const poem = item.form === '诗歌';
  const font = item.size || b.font;
  const step = font * b.leading;
  const lines: Line[] = [];
  let cursor = 0;
  for (const raw of item.body.split('\n')) {
    const letters = chars(raw);
    const blank = !raw.trim();
    const advance = blank ? step * (poem ? 0.64 : b.spacing) : step;
    let at = 0;
    do {
      const indent = !at && !blank && !poem && item.form !== '念头' && b.indent ? font * 2 : 0;
      const max = (item.vertical ? 526 : item.form === '念头' ? 300 : 410) - indent;
      let end = at,
        sum = 0;
      while (end < letters.length) {
        const c = letters[end];
        sum += item.vertical ? font : measure(c, font);
        if (sum > max && end > at) break;
        end++;
      }
      if (end < letters.length) {
        while (end > at + 1 && (closing.test(letters[end]) || opening.test(letters[end - 1])))
          end--;
      }
      const text = letters.slice(at, end).join('');
      const to = Math.min(item.body.length, cursor + text.length + Number(end === letters.length));
      lines.push({ text, from: cursor, to, advance, indent });
      at = end;
      cursor = to;
    } while (at < letters.length);
  }
  const pages: Part[] = [];
  let index = 0;
  while (index < lines.length) {
    const available = item.vertical ? 416 : pages.length ? 601 : 540;
    let end = index,
      used = 0,
      stanza = index;
    while (end < lines.length && used + lines[end].advance <= available) {
      used += lines[end].advance;
      if (!lines[end].text.trim()) stanza = end + 1;
      end++;
    }
    if (end < lines.length) {
      if (poem && stanza > index && lines.slice(index, stanza).some((l) => l.text.trim()))
        end = stanza;
      else if (!poem && end > index + 1) {
        const paragraphEnd = (k: number) =>
          item.body[lines[k].to - 1] === '\n' || lines[k].to === item.body.length;
        // Avoid one line of a paragraph left on either side of the break.
        if (!paragraphEnd(end - 1) && (paragraphEnd(end - 2) || paragraphEnd(end))) end--;
      }
    }
    end = Math.max(index + 1, end);
    const rows = lines.slice(index, end);
    pages.push({
      rows,
      font,
      from: rows[0].from,
      to: rows[rows.length - 1].to,
      continued: index > 0,
    });
    index = end;
  }
  return pages;
}
const cache = new WeakMap<Entry, { measure: Measure; key: string; parts: Part[] }>();
function partsFor(item: Entry, b: Book, measure: Measure) {
  const key = [b.font, b.indent, b.leading, b.spacing].join('/');
  const old = cache.get(item);
  if (old?.measure === measure && old.key === key) return old.parts;
  const parts = blocks(item, b, measure);
  cache.set(item, { key, measure, parts });
  return parts;
}
export const label = (i: Entry) => i.title || (i.form === '留白' ? '留白' : '未题名');
export function paginate(b: Book, measure: Measure) {
  const pages: Leaf[] = [{ kind: '封面', title: '封面' }];
  const issues: Problem[] = [];
  const starts = new Map<string, number>();
  const toc = b.items.filter((i) => i.form !== '留白');
  const sources = toc.filter((i) => i.form !== '分辑' && i.form !== '序言');
  const credits = b.credits && sources.length > 0;
  const count = toc.length + Number(credits);
  const per = b.note ? 8 : 12;
  // Fixed row heights and a reserved folio column make TOC length independent of folios.
  for (let n = 0; n < Math.max(count, 1); n += per)
    pages.push({
      kind: '目次',
      title: '目次',
      list: toc.slice(n, n + per),
      note: n + per >= count ? b.note : '',
    });
  const lastToc = pages.length;
  for (const [index, item] of b.items.entries()) {
    const title = label(item);
    if (item.start === 'right' && pages.length % 2)
      pages.push({ kind: '留白', title: '为「' + title + '」另起右页' });
    const page = pages.length + 1;
    starts.set(item.id, page);
    const parts = partsFor(item, b, measure);
    if (item.start === 'pair') {
      const next = b.items[index + 1];
      if (!next || item.mate !== next.id || parts.length !== 1 || next.start === 'pair')
        issues.push({ page, label: title + ' 无法与指定篇目对页，请调整篇序、篇幅或取消对页' });
      else if (page % 2) issues.push({ page, label: title + ' 需要从左页开始', fix: index });
    }
    if (!item.title.trim() && item.form !== '留白') issues.push({ page, label: '请填写篇名' });
    if (!item.body.trim() && !['分辑', '留白'].includes(item.form))
      issues.push({ page, label: title + ' 没有正文' });
    if (item.form === '摘录' && !item.author && !item.source)
      issues.push({ page, label: title + ' 请补充原作者或出处' });
    if (item.vertical && parts.length > 1)
      issues.push({ page, label: title + ' 竖排超出单页，请缩小字号或改回横排' });
    for (const part of parts) pages.push({ kind: '篇目', title, item, part });
  }
  const creditPage = credits ? pages.length + 1 : 0;
  if (credits)
    for (let n = 0; n < sources.length; n += 5)
      pages.push({ kind: '文字来处', title: '文字来处', list: sources.slice(n, n + 5) });
  if (b.writing) pages.push({ kind: '留给你的一页', title: '留给你的一页' });
  pages.push({ kind: '封底', title: '封底' });
  return { pages, issues, starts, creditPage, lastToc };
}
export type Plan = ReturnType<typeof paginate>;
