import { checkWork, createWork, type Work } from './works';
import { commit, read } from './storage';

// Note: see .agents/notes/implemented/2026-12-30-studio-books.md
// Convert the old plain-text envelope at the import boundary, before v2 validation.
export function migrateArchive(file: string) {
  const data = JSON.parse(file);
  if (data?.format !== 'newmaybe.studio' || data.version !== 1) return data;
  if (
    data.files !== undefined ||
    data.counts !== undefined ||
    !Array.isArray(data.items) ||
    data.items.some((v: Work) => v.book || v.image)
  )
    throw Error('旧版文字备份格式不符');
  return { ...data, version: 2, files: [], counts: [data.items.length, 0] };
}

const slots = ['poster', 'fragment', 'excerpt', 'formatter'] as const;
type Slot = (typeof slots)[number];
const key = (s: Slot) => 'newmaybe:studio:draft:' + s + ':v2';
export type OldDraft = { slot: Slot; raw: string };
export function legacyDrafts() {
  const result: OldDraft[] = [];
  for (const slot of slots) {
    const raw = localStorage.getItem(key(slot));
    if (raw !== null) result.push({ slot, raw });
  }
  return result;
}
export function convert({ slot, raw }: OldDraft) {
  const w = createWork(slot === 'fragment' || slot === 'excerpt' ? 'card' : slot);
  w.updated = w.created = 0;
  w.date = '';
  w.legacy = true;
  w.title =
    '待确认旧稿 · ' +
    { poster: '海报', fragment: '念头', excerpt: '拾遗', formatter: '文字排版' }[slot];
  if (slot === 'formatter') w.body = raw;
  else {
    const old = JSON.parse(raw);
    const keys =
      slot === 'poster'
        ? ['title', 'author', 'quote', 'subtitle', 'theme', 'ratio', 'align', 'watermark']
        : slot === 'excerpt'
          ? ['content', 'author', 'source', 'comment', 'pubDate', 'tags']
          : ['content', 'mood', 'location', 'pubDate'];
    if (Object.keys(old).length !== keys.length || keys.some((k) => typeof old[k] !== 'string'))
      throw Error('旧稿格式无法完整迁移');
    if (slot === 'poster') {
      const { title, author, quote, subtitle, theme, ratio, align, watermark } = old;
      Object.assign(w, {
        title,
        author,
        stamp: author,
        body: quote,
        subtitle,
        style: theme,
        ratio,
        align,
        watermark,
      });
    } else {
      w.card = slot;
      w.body = old.content;
      w.date = old.pubDate;
      if (slot === 'fragment') {
        w.genre = '念头';
        w.mood = old.mood;
        w.location = old.location;
      } else {
        w.genre = '摘录';
        w.author = old.author;
        w.source = old.source;
        w.tags = old.tags;
        w.comment = old.comment;
      }
    }
  }
  return checkWork(w);
}
async function identity(d: OldDraft) {
  const bytes = new TextEncoder().encode(JSON.stringify([d.slot, d.raw]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.');
}
function fields(w: Work) {
  return JSON.stringify({ ...w, id: '', rev: 0 });
}
export async function migrate(records: OldDraft[]) {
  const valid: OldDraft[] = [],
    items: Work[] = [];
  for (const item of records) {
    try {
      items.push(convert(item));
      valid.push(item);
    } catch {
      /* The source stays recoverable. */
    }
  }
  const ids = await commit(items, false, await Promise.all(valid.map(identity)));
  let count = 0;
  for (const [i, d] of valid.entries()) {
    const copy = await read(ids[i]);
    if (!copy || fields(copy) !== fields(items[i]) || localStorage.getItem(key(d.slot)) !== d.raw)
      continue;
    localStorage.removeItem(key(d.slot));
    count++;
  }
  return count;
}
