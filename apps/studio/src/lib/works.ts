import { checkBook, emptyBook, type Book } from './book';
import { localIsoDate } from '@newmaybe/content/authoring';
import { parseCitation, type Citation } from '@newmaybe/content/citation';
import type { ThemeType, RatioType, AlignType } from '../types';
import type { CardType } from '../features/creative/types';

// Note: see .agents/notes/implemented/2026-12-30-studio-workspace.md
export const kinds = {
  manuscript: '原稿',
  card: '卡片',
  poster: '海报',
  formatter: '混排稿',
  book: '文集',
};
export type Kind = keyof typeof kinds;
export type Tab = Kind | 'home' | 'library' | 'assets' | 'inspiration';
export const genres = ['诗歌', '散文', '摘录', '念头'] as const;
export const ratios: Record<RatioType, [number, number, string]> = {
  '9:16': [720, 1280, '竖屏壁纸'],
  '4:3': [960, 720, '经典刊印'],
  '1:1': [800, 800, '正方形'],
  '1.91:1': [1200, 630, '横版封面'],
};
export const themes: Record<ThemeType, string> = {
  paper: '米纸',
  dark: '黛墨',
  ochre: '赭石',
  bamboo: '竹青',
  cinnabar: '朱砂',
  withered: '枯木',
  sunset: '晚霞',
};
export interface Summary {
  id: string;
  kind: Kind;
  title: string;
  /** Library label, independent of the title on a picture. */
  name?: string;
  author: string;
  source: string;
  updated: number;
  created: number;
  rev: number;
  state: 'normal' | 'archived' | 'trashed';
  parent?: string;
  legacy?: boolean;
  image?: string;
  dependencies?: string[];
}
export interface Work extends Summary {
  book?: Book;
  body: string;
  genre: (typeof genres)[number];
  date: string;
  location: string;
  mood: string;
  comment: string;
  tags: string;
  prompt: string;
  showComment: boolean;
  style: ThemeType;
  ratio: RatioType;
  align: AlignType;
  scale: 1 | 2 | 3;
  card: CardType;
  subtitle: string;
  stamp: string;
  watermark: string;
  citation?: Citation;
  original?: string;
  range?: [number, number];
  parentRev?: number;
}
export function createWork(kind: Kind): Work {
  const now = Date.now();
  return {
    ...(kind === 'book' ? { book: emptyBook() } : {}),
    id: crypto.randomUUID(),
    kind,
    rev: 0,
    created: now,
    updated: now,
    title: '',
    state: 'normal',
    body: '',
    genre: kind === 'card' ? '念头' : '诗歌',
    author: '',
    source: '',
    date: localIsoDate(),
    location: '',
    mood: '',
    tags: '',
    comment: '',
    prompt: '',
    showComment: true,
    style: 'paper',
    ratio: '9:16',
    align: 'center',
    scale: 2,
    card: 'fragment',
    subtitle: '',
    stamp: '',
    watermark: '',
  };
}
export function summary(w: Work): Summary {
  const { id, kind, rev, created, updated, title, name, author, source, state, parent, legacy } = w;
  return {
    id,
    kind,
    rev,
    created,
    updated,
    title,
    name,
    author,
    source,
    state,
    parent,
    legacy,
    image: w.image,
    dependencies: w.book?.items.flatMap((i) => (i.workId ? [i.workId] : [])),
  };
}
export const displayName = (w: Summary) =>
  w.name?.trim() || w.title.trim() || '未命名' + kinds[w.kind];
export const selectedText = (w: Work) => (w.range ? w.body.slice(...w.range) : w.body);
export function derive(w: Work, kind: Kind, range?: [number, number]): Work {
  const copy = createWork(kind);
  const next: Work = {
    ...w,
    id: copy.id,
    created: copy.created,
    updated: copy.updated,
    rev: 0,
    state: 'normal',
    kind,
    legacy: false,
    range,
  };
  if (kind === w.kind) {
    if (kind === 'card' || kind === 'poster') next.name = displayName(w) + ' · 副本';
    else next.title = displayName(w) + ' · 副本';
    return next;
  }
  if (kind === 'book' || w.kind === 'book') throw Error('请使用文集选稿');
  if (kind === 'manuscript') next.image = undefined;
  next.name = undefined;
  next.parent = w.id;
  next.parentRev = w.rev;
  if (w.kind === 'manuscript') {
    next.comment = '';
    next.showComment = false;
  }
  if (kind === 'card') {
    if (w.genre === '摘录' || w.citation || w.author || w.source) next.card = 'excerpt';
    if (w.style === 'sunset') next.style = 'paper';
  }
  if (kind === 'poster' && !next.subtitle)
    next.subtitle = [w.author, w.source].filter(Boolean).join(' ');
  return next;
}

export function arrival(url: URL): { tab: Tab; work?: Work } {
  const q = url.searchParams,
    h = new URLSearchParams(url.hash.slice(1));
  const tab = q.get('tab'),
    text = h.get('draft') || q.get('content') || q.get('quote') || '';
  if (tab === 'inspiration' || tab === 'assets' || tab === 'library') return { tab };
  const kind =
    tab && Object.hasOwn(kinds, tab)
      ? (tab as Kind)
      : q.has('content')
        ? 'card'
        : text
          ? 'poster'
          : null;
  if (!kind) return { tab: 'home' };
  const w = createWork(kind);
  if (kind === 'book') return { tab: kind, work: w };
  w.body = text;
  const theme = h.get('theme');
  if (theme === 'bamboo' || theme === 'dark' || theme === 'ochre' || theme === 'paper')
    w.style = theme;
  const c = text ? parseCitation(h.get('citation')) : undefined;
  if (c) Object.assign(w, { citation: c, original: text, ...attribution(c) });
  return { tab: kind, work: w };
}
export function attribution(c: Citation, adapted = false): Partial<Work> {
  const credit =
    c.source === '《' + c.title + '》' ? c.author : [c.author, c.source].filter(Boolean).join(' ');
  const note = '据' + c.author + (c.source || '《' + c.title + '》') + '改写';
  return {
    title: c.title,
    author: adapted ? '' : c.author,
    source: adapted ? note : c.source,
    date: c.date,
    card: 'excerpt',
    genre: '摘录',
    stamp: adapted ? '' : c.author,
    subtitle: adapted ? note : credit,
  };
}
const isChoice = (t: unknown, choices: object) =>
  typeof t === 'string' && Object.hasOwn(choices, t);
export function validRange(text: string, pair: [number, number]) {
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !pair.every(Number.isSafeInteger) ||
    pair[0] < 0 ||
    pair[1] > text.length ||
    pair[1] <= pair[0]
  )
    return false;
  const seg = new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(text);
  return pair.every((i) => i === text.length || seg.containing(i)?.index === i);
}
export function checkWork(value: unknown): Work {
  const w = value as Work;
  const str = (s: unknown) => typeof s === 'string';
  const integer = (s: number) => Number.isSafeInteger(s) && s >= 0;
  const allowed = new Set([
    ...Object.keys(createWork('card')),
    'parent',
    'name',
    'parentRev',
    'book',
    'image',
    'legacy',
    'citation',
    'range',
    'original',
  ]);
  if (
    !w ||
    typeof w !== 'object' ||
    Object.keys(w).some((k) => !allowed.has(k)) ||
    !isChoice(w.kind, kinds) ||
    !str(w.id) ||
    !w.id ||
    w.id.length > 128 ||
    ![w.rev, w.created, w.updated].every(integer) ||
    w.created > 8e15 ||
    w.updated > 8e15 ||
    !['normal', 'archived', 'trashed'].includes(w.state) ||
    !genres.includes(w.genre) ||
    ![
      w.title,
      w.author,
      w.source,
      w.body,
      w.subtitle,
      w.stamp,
      w.watermark,
      w.prompt,
      w.location,
      w.mood,
      w.comment,
      w.tags,
      w.date,
    ].every(str) ||
    (w.date && !/^\d{4}-\d{2}-\d{2}$/.test(w.date)) ||
    typeof w.showComment !== 'boolean' ||
    !isChoice(w.style, themes) ||
    !isChoice(w.ratio, ratios) ||
    !['left', 'center'].includes(w.align) ||
    !['fragment', 'excerpt'].includes(w.card) ||
    (w.kind === 'card' && w.style === 'sunset') ||
    ![1, 2, 3].includes(w.scale) ||
    (w.legacy !== undefined && typeof w.legacy !== 'boolean') ||
    (w.name !== undefined && !str(w.name)) ||
    (w.parent !== undefined && !str(w.parent)) ||
    (w.parentRev !== undefined && !integer(w.parentRev)) ||
    (w.range !== undefined && !validRange(w.body, w.range)) ||
    (w.original !== undefined && !str(w.original))
  )
    throw Error('作品格式错误');
  if (
    w.image !== undefined &&
    (!str(w.image) ||
      !w.image ||
      w.image.length > 128 ||
      !['book', 'card', 'poster'].includes(w.kind))
  )
    throw Error('图片编号无效');
  if (w.kind === 'book') checkBook(w.book);
  else if (w.book !== undefined) throw Error('文集类型不符');
  if (w.citation !== undefined) {
    const c = parseCitation(JSON.stringify(w.citation));
    if (!c || !str(w.original)) throw Error('来源无效');
    return { ...w, citation: c };
  }
  return w;
}
