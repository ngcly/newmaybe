import { describe, it, expect } from 'vitest';
import { arrival, createWork, derive, selectedText, validRange } from './works';
import { convert } from './migrate';
import { archive, readArchive } from './files';
import { formatCjkText } from '../features/creative/text-formatter';
import { chars, splitPages, wrapLines } from '../features/creative/canvas-text';

describe('Studio local work', () => {
  it('creates independent arrivals for both current and previous callers', () => {
    const a = arrival(
      new URL('https://studio.newmaybe.com/?tab=card#draft=a%2Bb%26%23%0A&theme=dark'),
    );
    const b = arrival(new URL('https://studio.newmaybe.com/?content=a%2Bb'));
    expect(a.work?.body).toBe('a+b&#\n');
    expect(a.work?.style).toBe('dark');
    expect(b.work?.id).not.toBe(a.work?.id);
    expect(b.work?.author).toBe('');
    expect(arrival(new URL('https://studio.newmaybe.com/?quote=test')).tab).toBe('poster');
    expect(arrival(new URL('https://studio.newmaybe.com/')).tab).toBe('home');
  });
  it('maps each old shape once without inventing a title or date from the clock', () => {
    const f = convert({ slot: 'formatter', raw: '  甲\n\n乙\n' });
    expect(f.body).toBe('  甲\n\n乙\n');
    expect(f.updated).toBe(0);
    expect(
      convert({
        slot: 'poster',
        raw: JSON.stringify({
          title: '扉页',
          quote: '落雨',
          subtitle: '节选',
          author: '林',
          watermark: '雨',
          theme: 'sunset',
          ratio: '4:3',
          align: 'left',
        }),
      }),
    ).toMatchObject({ style: 'sunset', title: '扉页', body: '落雨', stamp: '林' });
    expect(
      convert({
        slot: 'fragment',
        raw: JSON.stringify({
          pubDate: '2025-04-02',
          mood: '晴',
          location: '咸宁',
          content: '窗外',
        }),
      }),
    ).toMatchObject({ body: '窗外', location: '咸宁', card: 'fragment' });
    expect(
      convert({
        slot: 'excerpt',
        raw: JSON.stringify({
          pubDate: '2025-04-02',
          source: '诗集',
          author: '某人',
          content: '落雨',
          comment: '轻声',
          tags: '诗歌',
        }),
      }),
    ).toMatchObject({ author: '某人', card: 'excerpt', comment: '轻声' });
    expect(() => convert({ slot: 'poster', raw: '{}' })).toThrow();
    expect(() => convert({ slot: 'excerpt', raw: '{' })).toThrow();
  });
  it('round-trips private sources independently and remaps dependencies', () => {
    const w = {
      ...createWork('manuscript'),
      title: '雨',
      body: '第一节\n\n第二节',
      comment: '私人批注',
    };
    const card = derive(w, 'card', [0, 3]);
    expect(selectedText(card)).toBe('第一节');
    expect(card.comment).toBe('');
    w.body = '新版本';
    const [source, picture] = readArchive(archive([w, card]));
    expect(source.id).not.toBe(w.id);
    expect(picture.parent).toBe(source.id);
    expect(selectedText(picture)).toBe('第一节');
    expect(source.comment).toBe('私人批注');
    expect(picture.body).toContain('第二节');
  });
  it('keeps the library name out of artwork and leaves unknown legacy fields intact', () => {
    const poster = { ...createWork('poster'), title: '书名', name: '试印' };
    const [copy] = readArchive(archive([derive(poster, 'poster')]));
    expect(copy.title).toBe('书名');
    expect(copy.name).toBe('试印 · 副本');
    expect(() =>
      convert({
        slot: 'fragment',
        raw: JSON.stringify({
          pubDate: '2025-04-02',
          mood: '',
          location: '',
          content: '旧稿',
          extra: '不能忽略',
        }),
      }),
    ).toThrow();
  });
  it('rejects malformed backups before writes', () => {
    const w = createWork('poster');
    for (const bad of [
      { id: '' },
      { range: [0, 300] },
      { style: 'other' },
      { citation: { url: 'javascript:alert(1)' } },
      { kind: 'toString' },
      { rev: -1 },
    ]) {
      expect(() =>
        readArchive(
          JSON.stringify({ version: 1, format: 'newmaybe.studio', items: [{ ...w, ...bad }] }),
        ),
      ).toThrow();
    }
    expect(() => readArchive(archive([w, w]))).toThrow();
  });
});
describe('Studio typography', () => {
  it('preserves markup, line breaks, decimal points and intentional indentation', () => {
    const text =
      '   我用React19  写作。  \n\n\n`用Astro5` 与 https://test.example/a?b=1.0\n[示例A](https://x.cn) 3.14';
    const result = formatCjkText(text, true).output;
    expect(result).toBe(text.replace('用React', '用 React'));
    expect(formatCjkText(result, true).output).toBe(result);
  });
  it('keeps graphemes and punctuation together and respects blank stanza boundaries', () => {
    const text = '𠀀👩🏽‍💻á';
    expect(chars(text)).toHaveLength(3);
    expect(validRange(text, [0, 1])).toBe(false);
    const ctx = {
      measureText: (x: string) => ({ width: chars(x).length }),
    } as CanvasRenderingContext2D;
    expect(wrapLines(ctx, '一二三，雨', 3)).toEqual(['一二', '三，雨']);
    expect(wrapLines(ctx, '一二《雨》', 3)).toEqual(['一二', '《雨》']);
    const lines = Array.from({ length: 14 }, (_, i) => String(i + 1));
    lines.splice(6, 0, '');
    const parts = splitPages(lines, 7);
    expect(parts.map((p) => p.length)).toEqual([6, 7, 1]);
    expect(parts.flat()).toEqual(lines.filter(Boolean));
  });
});
