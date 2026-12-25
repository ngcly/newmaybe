// 把“精读篇目”模糊匹配到章节号
const NOTE = /[（(].*?[)）]/g;
const strip = (s: string) => s.replace(/[^一-龥a-zA-Z0-9]/g, '');
function normTitle(s: string): string {
  return strip(s.replace(NOTE, ''));
}
function isSubseq(m: string, t: string): boolean {
  let i = 0;
  for (const c of t) if (c === m[i]) i++;
  return i >= m.length;
}
// 篇目的括注（作者、出处或说明），如「青玉案（辛弃疾）」里的「辛弃疾」
function note(s: string): string {
  const m = s.match(/[（(](.*?)[)）]/);
  return m ? strip(m[1]) : '';
}
// 「第四本」「卷三」这类分部序数，一至九十九；不是序数时为 0
function ordinal(segment: string): number {
  const digits = segment.match(/^(?:第|卷)([一二三四五六七八九十]+)[本卷部集]?$/)?.[1];
  if (!digits) return 0;
  const n = (c: string | undefined) => (c ? '一二三四五六七八九'.indexOf(c) + 1 : 0);
  const ten = digits.indexOf('十');
  if (ten < 0) return digits.length === 1 ? n(digits) : 0;
  return (ten === 0 ? 1 : n(digits[ten - 1])) * 10 + n(digits[ten + 1]);
}
export function matchChapter(must: string, chapters: string[]): number {
  const m = normTitle(must);
  if (m.length < 2) return -1;
  const titles = chapters.map(normTitle);
  const where = (test: (title: string) => boolean) =>
    titles.flatMap((title, i) => (test(title) ? [i] : []));
  // 同名的篇目（几首《青玉案》）先按括注找：章节名里也有这位作者的那一章
  const n = note(must);
  const pick = (hits: number[]) => (n && hits.find((i) => chapters[i].includes(n))) || hits[0];

  // 整条篇目：先找同名的章节，再找章节名里含有它的（「项羽本纪」之于「项羽本纪第七」）
  for (const hits of [where((t) => t === m), where((t) => t.includes(m))])
    if (hits.length) return pick(hits);

  // 「诗律｜律诗的平仄」「卷一·天文」：篇目带着所属的部分，章节名只是其中一段，越靠后的段越具体。
  // 只认整段相同，否则靠前的短章节名（「韵」「平仄」「月夜」）会抢走别的篇目。
  const segments = must
    .replace(NOTE, '')
    .split(/[｜|·\s]+/)
    .map(strip);
  for (let s = segments.length - 1; s >= 0 && segments.length > 1; s--) {
    if (segments[s].length < 2) continue;
    const hits = where((t) => t === segments[s]);
    if (!hits.length) continue;
    // 各本都有的「第三折」：前面的「第四本」指第四次出现的那一章
    const part = segments.slice(0, s).map(ordinal).filter(Boolean).pop();
    if (hits.length > 1 && part && part <= hits.length) return hits[part - 1];
    return pick(hits);
  }

  if (m.length >= 3) return titles.findIndex((t) => isSubseq(m, t));
  return -1;
}
