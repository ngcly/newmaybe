import { resolveSubdomainBrowser } from '@newmaybe/content/utils';
import { parseCitation } from '@newmaybe/content/citation';
import { entry, emptyBook, type Entry } from '../../lib/book';
import type { Work } from '../../lib/works';

type PublicRow = {
  id: string;
  url: string;
  title: string;
  type: string;
  category: string;
  content: string;
  pubDate: string;
};
export function fromPublic(p: PublicRow): Entry | undefined {
  if (
    !p ||
    !['posts', 'fragments'].includes(p.type) ||
    typeof p.content !== 'string' ||
    !p.content.trim() ||
    !p.id?.startsWith(p.type + '/')
  )
    return;
  const slug = p.id.slice(p.type.length + 1);
  const fragment = p.type === 'fragments';
  const expected =
    'https://newmaybe.com/' + (fragment ? 'fragments/#' + slug : 'writing/' + slug + '/');
  if (p.url !== expected || !/^[\w-]+$/.test(slug)) return;
  const citation = parseCitation(
    JSON.stringify({
      version: 1,
      url: expected,
      title: p.title,
      date: p.pubDate,
      author: 'newmaybe',
      source: '《' + p.title + '》',
    }),
  );
  if (!citation) return;
  const body = p.content.replace(/ {2}\n/g, '\n');
  return {
    ...entry(fragment ? '念头' : p.category === '诗歌' ? '诗歌' : '散文'),
    publicId: p.id,
    citation,
    body,
    original: body,
    title: p.title,
    author: citation.author,
    date: p.pubDate,
    scope: '整篇',
  };
}
export async function publicEntries(signal?: AbortSignal) {
  const r = await fetch(resolveSubdomainBrowser('https://newmaybe.com/all-content.json'), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!r.ok) throw Error();
  const rows: PublicRow[] = await r.json();
  return rows.map(fromPublic).filter((p): p is Entry => !!p);
}
export function example(rows: Entry[]): Partial<Work> {
  const items = [
    'posts/rainy_alley_remembered',
    'fragments/240601-rain',
    'posts/that_year_that_person_that_road',
  ].map((id) => {
    const e = rows.find((p) => p.publicId === id);
    if (!e) throw Error('缺少样书原文');
    return { ...e };
  });
  Object.assign(items[1], {
    title: '窗外的雨',
    source: '咸宁 · 雨天',
    start: 'pair',
    mate: items[2].id,
  });
  return {
    title: '雨落在两首诗之间',
    author: 'newmaybe',
    stamp: '雨',
    subtitle: '新可能　／　诗与念头',
    book: {
      ...emptyBook(),
      items,
      note: '雨巷里，一本旧书的纸已经泛黄。到了咸宁，雨又把整座城市洗成了白纸。翻过这一页，风把落叶叠成了回忆。',
      writing: true,
      prompt: '你记得哪一场雨，或哪一条路？',
    },
  };
}
