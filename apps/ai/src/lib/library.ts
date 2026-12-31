import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';
import type { Reading, Thread } from '../types';
import { study, chapterLink } from './tools';
import type { ContentItem } from '../utils/rag';

export interface Book {
  id: string;
  title: string;
  author: string;
  chapters: string[];
  how: string;
  practice: string;
}
let loading: Promise<Book[]> | undefined;
export async function publicJson(url: string) {
  const response = await fetch(resolve(url), {
    credentials: 'omit',
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw Error('无法读取目录');
  return response.json();
}
export function books() {
  return (loading ??= publicJson(study + '/library.json')
    .then((data: Book[]) => {
      if (
        !Array.isArray(data) ||
        !data.length ||
        data.some(
          (b) =>
            !/^\w+$/.test(b.id) ||
            typeof b.title !== 'string' ||
            !Array.isArray(b.chapters) ||
            !b.chapters.length ||
            !b.chapters.every((t) => typeof t === 'string'),
        )
      )
        throw Error('书目不可用');
      return data;
    })
    .catch((e) => {
      loading = undefined;
      throw e;
    }));
}
function numberOf(word: string) {
  if (/^\d+$/.test(word)) return Number(word);
  const [a, b] = word.split('十');
  const digit = (s: string) => '零一二三四五六七八九'.indexOf(s);
  return b === undefined ? digit(a) : (digit(a) || 1) * 10 + digit(b);
}
export function findChapter(query: string, items: Book[], prior?: Thread['chapter']) {
  const explicit = items.find((b) => query.includes(b.title));
  const number = query.match(/第([一二三四五六七八九十\d]+)[章节回篇]/)?.[1];
  const previous = items.find((b) => b.id === prior?.id);
  let book = explicit || previous;
  let index = -1;
  let length = 1;
  const titlePart = query.replace(/[《》]/g, '');
  for (const b of explicit ? [explicit] : items) {
    b.chapters.forEach((name, n) => {
      const label = name
        .replace(/第[一二三四五六七八九十百\d]+$/, '')
        .replace(/^第\S+?\s+/, '')
        .trim();
      if (label.length > length && label !== b.title && titlePart.includes(label)) {
        index = n;
        book = b;
        length = label.length;
      }
    });
  }
  if (!book) return;
  if (index < 0 && !explicit && /《[^》]+》/.test(query)) return;
  if (number) index = numberOf(number) - 1;
  else if (index < 0)
    index =
      prior?.id === book.id
        ? prior.index + (/下一[篇章回]/.test(query) ? 1 : /上一[篇章回]/.test(query) ? -1 : 0)
        : 0;
  if (index < 0 || index >= book.chapters.length)
    throw Error('《' + book.title + '》共 ' + book.chapters.length + ' 章，请换一个章节。');
  return { book, index };
}
// Only public chapter data is cached. Release the previous chapter when moving on.
const chapters = new WeakMap<Book, { index: number; pending: Promise<ContentItem> }>();
export function chapterDoc(book: Book, index: number): Promise<ContentItem> {
  const entry = chapters.get(book);
  if (entry?.index === index) return entry.pending;
  const pending = loadChapter(book, index).catch((error) => {
    if (chapters.get(book)?.pending === pending) chapters.delete(book);
    throw error;
  });
  chapters.set(book, { index, pending });
  return pending;
}

async function loadChapter(book: Book, index: number): Promise<ContentItem> {
  const data = (await publicJson(study + '/texts/' + book.id + '/' + index + '.json')) as {
    paras: string[][];
  };
  return {
    id: 'study/' + book.id + '/' + index,
    title: '《' + book.title + '》' + book.chapters[index],
    url: chapterLink(book.id, index),
    type: '古籍',
    category: '古籍',
    author: book.author,
    pubDate: '',
    content: data.paras.map((p) => p.join('')).join('\n\n'),
  };
}
export function readingPlan(
  query: string,
  items: Book[],
  start?: ReturnType<typeof findChapter>,
): Reading[] {
  const amount = query.match(/([一二三四五六七八九十\d]+)天/)?.[1];
  const days = amount ? numberOf(amount) : /月/.test(query) ? 30 : 7;
  if (days < 1 || days > 31) throw Error('可以分段制定计划，每次请选择 1 到 31 天。');
  const ids = /诗|词/.test(query)
    ? ['tang300', 'shijing', 'songci300', 'nalan', 'gushi19', 'chuci', 'huajianji']
    : ['lunyu', 'shishuoxinyu', 'zhuangzi', 'guwenguanzhi', 'mengzi', 'taoan', 'fusheng'];
  const pool = ids.flatMap((id) => items.filter((b) => b.id === id));
  if (!pool.length) pool.push(...items);
  return Array.from({ length: days }, (_, day) => {
    const b = start?.book ?? pool[day % pool.length];
    const n = start ? start.index + day : Math.floor(day / pool.length);
    const index = n % b.chapters.length;
    return {
      id: b.id,
      index,
      title: b.title,
      chapter: b.chapters[index],
      task:
        (n >= b.chapters.length ? '复读，换一个角度记录心得。' : day % 2 ? b.practice : b.how) ||
        '读完后，摘录最喜欢的一句。',
    };
  });
}
