import { parseCitation, type Citation } from '@newmaybe/content/citation';
import type { Work } from './works';

// Note: see .agents/notes/implemented/2026-12-30-studio-books.md
export const forms = ['诗歌', '散文', '摘录', '念头', '分辑', '序言', '留白'] as const;
export const papers = ['月白', '松烟', '杏笺', '竹纸'] as const;
type Paper = (typeof papers)[number];
export interface Entry {
  id: string;
  title: string;
  body: string;
  author: string;
  date: string;
  source: string;
  form: (typeof forms)[number];
  scope: '整篇' | '节选' | '来源待核';
  citation?: Citation;
  original?: string;
  workId?: string;
  revision?: number;
  publicId?: string;
  start: 'auto' | 'right' | 'pair';
  mate?: string;
  vertical: boolean;
  size: number;
  edited?: boolean;
}
export type Setting = {
  paper: Paper;
  font: number;
  leading: number;
  spacing: number;
  indent: boolean;
  vertical: boolean;
  rain: boolean;
};
export type Book = Setting & {
  items: Entry[];
  note: string;
  writing: boolean;
  prompt: string;
  credits: boolean;
  back: string;
};
export const initial: Setting = {
  paper: '月白',
  font: 16,
  leading: 1.75,
  spacing: 0.45,
  indent: true,
  vertical: true,
  rain: true,
};
export function emptyBook(): Book {
  return {
    ...initial,
    items: [],
    note: '',
    writing: false,
    prompt: '',
    credits: true,
    back: '新可能　·　创作工坊',
  };
}
export function entry(form: Entry['form'] = '散文'): Entry {
  return {
    id: crypto.randomUUID(),
    title: '',
    body: '',
    author: '',
    date: '',
    source: '',
    form,
    scope: '来源待核',
    start: 'auto',
    vertical: false,
    size: 0,
  };
}
export function snapshot(w: Work): Entry {
  return {
    ...entry(w.genre),
    title: w.title,
    author: w.author,
    source: w.source,
    date: w.date,
    body: w.range ? w.body.slice(...w.range) : w.body,
    scope: w.range ? '节选' : w.citation ? '来源待核' : '整篇',
    workId: w.id,
    revision: w.rev,
    citation: w.citation,
    original: w.original,
    edited: w.original !== undefined && w.original !== w.body,
  };
}
export function checkSetting(v: Setting) {
  return (
    !!v &&
    papers.includes(v.paper) &&
    [14, 16, 18].includes(v.font) &&
    [1.5, 1.75, 2].includes(v.leading) &&
    [0, 0.45, 1].includes(v.spacing) &&
    [v.indent, v.vertical, v.rain].every((x) => typeof x === 'boolean')
  );
}
const str = (v: unknown) => typeof v === 'string';
const key = (s: string | undefined) => s === undefined || (str(s) && !!s && s.length <= 128);
export function checkBook(b: Book | undefined) {
  if (
    !b ||
    !checkSetting(b) ||
    ![b.note, b.back, b.prompt].every(str) ||
    typeof b.writing !== 'boolean' ||
    typeof b.credits !== 'boolean' ||
    !Array.isArray(b.items) ||
    b.items.length > 500 ||
    Object.keys(b).some((k) => !Object.hasOwn(emptyBook(), k))
  )
    throw Error('文集格式错误');
  const ids = new Set<string>();
  const keys = new Set([
    ...Object.keys(entry()),
    'citation',
    'original',
    'workId',
    'revision',
    'publicId',
    'mate',
    'edited',
  ]);
  for (const i of b.items) {
    if (
      !i ||
      Object.keys(i).some((k) => !keys.has(k)) ||
      !i.id ||
      !key(i.id) ||
      ids.has(i.id) ||
      ![i.title, i.body, i.author, i.source, i.date].every(str) ||
      !forms.includes(i.form) ||
      !['整篇', '节选', '来源待核'].includes(i.scope) ||
      !['auto', 'right', 'pair'].includes(i.start) ||
      ![0, 14, 16, 18].includes(i.size) ||
      typeof i.vertical !== 'boolean' ||
      (i.edited !== undefined && typeof i.edited !== 'boolean') ||
      ![i.workId, i.publicId, i.mate].every(key) ||
      (i.revision !== undefined && (!Number.isSafeInteger(i.revision) || i.revision < 0)) ||
      (i.original !== undefined && !str(i.original)) ||
      (i.citation !== undefined && !parseCitation(JSON.stringify(i.citation)))
    )
      throw Error('篇目或出处无效');
    ids.add(i.id);
  }
}
