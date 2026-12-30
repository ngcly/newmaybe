import { describe, it, expect } from 'vitest';
import { arrange, locate } from './lines';
import { editions, experimentFor, publicEditions } from '@newmaybe/content/lab';
import { History, fit, sample, moving, printArea, type Stroke } from './ink';
import { volumeOf } from './sound';
import { publish, refrains } from './catalog';
import { train } from '../data/pieces';
import { countWords, incoming, outbound, limit } from './transfer';
import { sheet, compare } from './draft-store';

const original = {
  id: '240610-train',
  data: { pubDate: new Date(2026, 5, 10), draft: false },
  body: train.lines.join('') + '\n',
};
const row = { ...sheet('甲'), revision: 1, updated: 1 };
describe('Lab paper', () => {
  it('persists a recovery copy for stale revisions and resolves only against the reviewed revision', () => {
    const result = compare(row, { expected: 0, value: sheet('乙') });
    expect(result).toMatchObject({
      conflict: true,
      row: { body: '甲', revision: 2, recovery: { body: '乙' } },
    });
    const newer = compare(result.row, { expected: 1, value: sheet('丙'), resolve: true });
    expect(newer.row).toEqual(result.row);
    const decided = compare(result.row, { expected: 2, value: sheet('乙'), resolve: true });
    expect(decided.row).toMatchObject({ revision: 3, body: '乙' });
    expect(decided.row).not.toHaveProperty('recovery');
  });
  it('does not let delayed position saves or interrupted migration overwrite text', () => {
    expect(compare(row, { expected: 0, value: sheet('乙'), positionOnly: true }).row).toBe(row);
    expect(compare(row, { expected: 0, value: sheet('乙'), receipt: 'old' }).row).toBe(row);
    expect(
      compare(row, { expected: 1, value: { ...sheet('甲'), caret: 0 }, positionOnly: true }).row,
    ).toMatchObject({ revision: 1, caret: 0 });
  });
  it('treats a prompt and a draft as distinct, preserving whitespace, literal signs and line breaks', () => {
    const text = '  𠮷，风 + & #\n雨  ';
    const url = new URL(
      'https://lab.newmaybe.com/zen-writer/#' +
        new URLSearchParams({ prompt: '问题', draft: text, theme: 'paper' }),
    );
    expect(incoming(url)).toEqual({ body: text, prompt: '问题' });
    const href = new URL(outbound('manuscript', text));
    expect(href.search).toBe('?tab=manuscript');
    expect(new URLSearchParams(href.hash.slice(1)).get('draft')).toBe(text);
    expect(outbound('card', '雨'.repeat(2000)).length).toBeGreaterThan(limit);
  });
  it.each([
    '?draft=bad',
    '#draft=%zz',
    '#draft=%E0%A4',
    '#extra=data',
    '#draft=1&draft=2',
    '#prompt=+',
  ])('does not accept malformed transfer %s', (path) => {
    expect(incoming(new URL('https://lab.newmaybe.com/' + path))).toHaveProperty('warning');
  });
});
describe('Lab editions', () => {
  it('checks source, draft status, line order and trailing content before publication', () => {
    expect(publish(train, original)).toMatchObject({
      lines: train.lines,
      citation: { url: 'https://newmaybe.com/fragments/#240610-train', date: '2026-06-10' },
    });
    for (const bad of [
      undefined,
      { ...original, body: '没有这句话' },
      { ...original, id: 'other' },
      { ...original, body: original.body + '新增' },
      { ...original, data: { ...original.data, draft: true } },
    ])
      expect(() => publish(train, bad)).toThrow();
  });
  it('keeps stanza boundaries and graphemes across pages, including identical refrains', () => {
    const lines = '𠮷雨é\n\n雪飘\n\n雪飘';
    const { pages, parts } = arrange(lines, 2, 2);
    expect(parts).toBe(3);
    expect(pages.flat().flatMap((l) => l.letters)).toEqual([
      '𠮷',
      '雨',
      'é',
      '雪',
      '飘',
      '雪',
      '飘',
    ]);
    expect(locate(pages, lines.lastIndexOf('雪'))).toBe(pages.length - 1);
    expect(countWords('𠮷，é。 \n')).toBe(2);
  });
});

describe('Lab listening and ink', () => {
  it('keeps an explicit zero volume, rejects invalid browser preferences', () => {
    expect([null, '', '-1', 'NaN', '200', '0', '17', '100'].map(volumeOf)).toEqual([
      50, 50, 50, 50, 50, 0, 17, 100,
    ]);
  });
  const stroke = (): Stroke => ({
    color: 'ink',
    size: 0.05,
    spread: 0.5,
    seed: 12,
    time: 100,
    wet: false,
    points: [],
  });
  it('samples a stroke by physical distance and bounds the number of marks', () => {
    const s = stroke();
    sample(s, { x: 0, y: 0 }, 2);
    sample(s, { x: 1, y: 0 }, 2);
    expect(s.points.length).toBeGreaterThan(50);
    expect(s.points.at(-1)).toEqual({ x: 1, y: 0 });
    for (let i = 0; i < 30; i++) sample(s, { x: i % 2, y: 0 }, 2);
    expect(s.points.length).toBeLessThanOrEqual(1200);
    expect(moving(s, 2000)).toBe(false);
    expect(moving({ ...s, wet: true }, 2000)).toBe(true);
    expect(moving({ ...s, wet: true }, 5701)).toBe(false);
  });
  it('limits undo history and preserves marks across reversible clears', () => {
    const book = new History();
    const first = stroke();
    book.push(first);
    for (let i = 0; i < 19; i++) book.push(stroke());
    expect(book.push('clear')).toBe(first);
    expect(book.visible()).toHaveLength(0);
    book.undo();
    expect(book.visible()).toHaveLength(19);
    book.redo();
    expect(book.visible()).toHaveLength(0);
    book.undo();
    book.push(stroke());
    expect(book.future).toHaveLength(0);
  });
  it('fits without stretching, crops from a chosen edge and halves export dimensions', () => {
    expect(fit(300, 500, 2)).toEqual({ x: 0, y: 175, w: 300, h: 150 });
    const large = printArea(2, 'cover', false, 1);
    expect(large).toMatchObject({ width: 1748, height: 2480, left: 1748 - 4960 });
    expect(printArea(0.6, 'card', true, 0)).toMatchObject({ width: 800, height: 500 });
  });
});
describe('Lab publication', () => {
  it('removes withdrawn work and refuses duplicate slugs or IDs', () => {
    expect(publicEditions([{ ...editions.train, enabled: false }, editions.snow])).toEqual([
      editions.snow,
    ]);
    expect(() => publicEditions([editions.rain, editions.rain])).toThrow();
    expect(experimentFor('posts/snowflake_song')?.url).toBe(
      'https://lab.newmaybe.com/floating-verse/?piece=snow',
    );
    expect(experimentFor('posts/private')).toBeUndefined();
  });
  it('indexes the two refrains by original position and context, rejecting a changed repeat', () => {
    const repeated = '雪花飘啊飘，\n乙\n丙\n丁\n戊\n己';
    const body = ['题', '你快乐的眉梢。', repeated, '当年雪泥', repeated, '记忆随风'].join('\n\n');
    const { starts } = refrains(body, [3, 5]);
    expect(starts).toEqual([body.indexOf(repeated), body.lastIndexOf(repeated)]);
    expect(() => refrains(body.replace('当年雪泥', '别的句子'), [3, 5])).toThrow();
    expect(() => refrains(body.replace('己', '庚'), [3, 5])).toThrow();
    expect(arrange(body, 4, 36, true).pages.map((p) => p[0].part)).toEqual([1, 3, 4, 5, 6]);
  });
});
