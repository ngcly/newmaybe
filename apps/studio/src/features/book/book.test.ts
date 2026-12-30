import { describe, it, expect } from 'vitest';
import { emptyBook, entry, checkBook, snapshot } from '../../lib/book';
import { createWork, checkWork } from '../../lib/works';
import { archive, readArchive, restoreArchive } from '../../lib/files';
import { checkMaterial } from '../../lib/material';
import { blocks, paginate } from './layout';
import { fromPublic } from './selection';

const measure = (_: string, size: number) => size;
const poem = (title: string) => ({ ...entry('诗歌'), title, body: '第一节\n下一行\n\n第二节' });
describe('Studio pagination', () => {
  it('consumes every UTF-16 range exactly once across a long work and keeps explicit blank lines', () => {
    const unit = '　“风吹过。”👩🏽‍💻，一座城。\n\n\n夜半。\n';
    const i = { ...entry(), body: unit.repeat(500) };
    const parts = blocks(i, emptyBook(), measure);
    expect(parts.length).toBeGreaterThan(30);
    expect(parts.map((p) => i.body.slice(p.from, p.to)).join('')).toBe(i.body);
    let at = 0;
    for (const p of parts) {
      expect(p.from).toBe(at);
      expect(p.rows.length).toBeGreaterThan(0);
      at = p.to;
    }
    expect(at).toBe(i.body.length);
  });
  it('recalculates multi-page contents, right-hand section openings and the credits folios', () => {
    const items = Array.from({ length: 50 }, (_, i) => poem('作品' + i));
    const b = { ...emptyBook(), items, note: '编者按' };
    items[1].start = 'right';
    items[2].body = '正文'.repeat(3100);
    const p = paginate(b, measure);
    expect(p.lastToc).toBe(8);
    expect(p.pages[p.creditPage - 1].kind).toBe('文字来处');
    expect(p.starts.get(items[1].id)! % 2).toBe(1);
    expect(p.pages.filter((p) => p.kind === '目次').flatMap((p) => p.list)).toEqual(items);
    for (const i of items) expect(p.pages[p.starts.get(i.id)! - 1].item).toBe(i);
    expect(p.issues).toEqual([]);
  });
  it('preserves a binding to the intended opening after reordering, never silently pairs another text', () => {
    const a = poem('甲'),
      b = poem('乙'),
      c = poem('丙');
    a.start = 'pair';
    a.mate = b.id;
    const plan = (...items: (typeof a)[]) => paginate({ ...emptyBook(), items }, measure);
    expect(plan(c, a, b).issues).toEqual([]);
    expect(plan(a, b, c).issues[0]).toMatchObject({ page: 3, fix: 0 });
    expect(plan(a, c, b).issues[0].label).toContain('指定篇目');
    const tall = { ...c, vertical: true, body: '长诗\n'.repeat(50) };
    expect(plan(tall).issues[0].label).toContain('竖排');
  });
  it('respects punctuation and creates a stable section exception', () => {
    const item = { ...poem('诗'), body: '雨'.repeat(25) + '。天晴', size: 16 };
    const b = { ...emptyBook(), items: [item] };
    const p = paginate(b, measure);
    expect(p.pages[2].part!.rows[1].text).toBe('雨。天晴');
    const second = paginate({ ...b, note: '新序' }, measure);
    expect(p.pages[2].part).toBe(second.pages[2].part);
  });
});
describe('Studio book library', () => {
  it('takes a fixed selected copy without private annotations and remaps its external reference', () => {
    const w = {
      ...createWork('manuscript'),
      title: '一篇',
      body: '正文一\n正文二',
      comment: '私人',
      range: [0, 3] as [number, number],
      rev: 2,
    };
    const text = snapshot(w);
    const book = createWork('book');
    book.book!.items = [text];
    w.body = '原文已改';
    expect(text.body).toBe('正文一');
    expect(text.scope).toBe('节选');
    expect(archive([book])).not.toContain('私人');
    const [a, b] = readArchive(archive([w, book]));
    expect(b.book!.items[0]).toMatchObject({ workId: a.id, revision: 1, body: '正文一' });
    expect(readArchive(archive([book]))[0].book!.items[0].workId).toBeUndefined();
  });
  it('imports v1 text once and rejects incomplete backups, bad URL metadata and duplicate item identities', async () => {
    const w = createWork('manuscript');
    const imported = await restoreArchive(
      JSON.stringify({ version: 1, format: 'newmaybe.studio', items: [w] }),
    );
    expect(imported.items[0].id).not.toBe(w.id);
    const item = poem('雨');
    expect(() => checkBook({ ...emptyBook(), items: [item, item] })).toThrow();
    expect(() =>
      checkWork({
        ...createWork('book'),
        book: { ...emptyBook(), items: [{ ...item, citation: { url: 'https://invalid.local' } }] },
      }),
    ).toThrow();
    const data = JSON.parse(archive([w]));
    data.counts[1]++;
    await expect(restoreArchive(JSON.stringify(data))).rejects.toThrow();
    expect(() => archive([{ ...createWork('book'), image: 'missing' }])).toThrow();
    expect(() =>
      checkMaterial({ id: 'x', name: 'y', kind: '版式', seal: '雨', settings: emptyBook() }),
    ).toThrow();
  });
  it('checks both the public id and canonical link and excludes composite excerpts', () => {
    const row = {
      id: 'posts/poem',
      type: 'posts',
      category: '诗歌',
      title: '诗',
      url: 'https://newmaybe.com/writing/poem/',
      content: '第一行  \n第二行',
      pubDate: '2026-01-02',
    };
    expect(fromPublic(row)?.body).toBe('第一行\n第二行');
    expect(fromPublic({ ...row, url: row.url + '?q=x' })).toBeUndefined();
    expect(fromPublic({ ...row, id: 'posts/b' })).toBeUndefined();
    expect(fromPublic({ ...row, type: 'excerpts' })).toBeUndefined();
  });
});
