import { afterEach, expect, test, vi } from 'vitest';
import { finish, prepare, selectWorks } from './assistant';
import { findChapter, readingPlan, type Book } from './library';
import { originLink, suggest } from './tools';
import type { Thread } from '../types';

const thread: Thread = { id: 't', updated: 0, draft: '', pins: [], messages: [] };
const works = [
  { title: '记忆里的雨巷', content: '雨落在巷口' },
  { title: '那年，那人，那条路', content: '我在等风，风却不是你。' },
].map((d, i) => ({
  ...d,
  id: 'posts/' + i,
  url: 'https://newmaybe.com/writing/' + i + '/',
  type: 'posts',
  category: '诗歌',
  pubDate: '2025-01-01',
}));
const book: Book = {
  id: 'zhuangzi',
  title: '庄子',
  author: '庄周',
  chapters: ['逍遥游第一', '齐物论第二'],
  how: '通读全文',
  practice: '选一句仿写',
};
afterEach(() => {
  vi.unstubAllGlobals();
});

test('exact lines, named works and follow-up questions keep the right sources', async () => {
  const line = await prepare('“风却不是你”出自哪首诗？', thread, works, [], false);
  expect(line.answer).toContain(works[1].title);
  expect((await prepare('风却不是你出自哪里？', thread, works, [], false)).answer).toContain(
    works[1].title,
  );
  expect(line.result.references?.map((r) => r.id)).toEqual(['posts/1']);
  const pair = await prepare(
    '比较《记忆里的雨巷》和《那年，那人，那条路》的结尾',
    thread,
    works,
    [],
    false,
  );
  const next: Thread = {
    ...thread,
    messages: [{ id: 'r', role: 'assistant', timestamp: '', text: '解读', ...pair.result }],
  };
  expect(selectWorks('这两首的开头呢？', next, works)).toEqual(works);
  expect(selectWorks('白天为什么能看到月亮？', next, works)).toEqual([]);
});

test.each(['第一次来北京怎么玩？', '制定七天英语学习计划', '帮我给同事写一封邮件'])(
  'ordinary requests stay independent of the index and reading lists — %s',
  async (q) => {
    const turn = await prepare(q, thread, works, [book], true);
    expect(turn.answer).toBeUndefined();
    expect(turn.result.references).toBeUndefined();
    expect(turn.result.tools).toEqual([]);
  },
);

test('chapters open at the beginning unless a passage is quoted', async () => {
  const start = '北冥有鱼。' + '甲'.repeat(800);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ paras: [[start], ['惠子谓庄子曰']] })),
  );
  const open = await prepare('带我读《庄子》的《逍遥游》', thread, works, [book], false);
  expect(open.result.references?.[0].excerpt).toMatch(/^北冥有鱼/);
  const explain = await prepare(
    '“惠子谓庄子曰”如何翻译？',
    { ...thread, chapter: open.reading },
    works,
    [book],
    false,
  );
  expect(explain.result.references?.[0].excerpt).toContain('惠子谓庄子曰');
  expect(explain.prompt).toContain('作者: 庄周');
  const elsewhere = await prepare(
    '帮我写封请假邮件',
    {
      ...thread,
      chapter: open.reading,
      messages: [{ id: 'r', role: 'assistant', timestamp: '', text: '共读' }],
    },
    works,
    [book],
    false,
  );
  expect(elsewhere.result.references).toBeUndefined();
  expect(elsewhere.reading).toBeUndefined();
  const outside = await prepare('制定《小王子》的七天阅读计划', thread, works, [book], false);
  expect(outside.result.days).toBeUndefined();
  expect(outside.prompt).toContain('没有找到指定篇目');
  expect(findChapter('再读下一章', [book], open.reading)?.index).toBe(1);
  expect(() => findChapter('读《庄子》第三章', [book])).toThrow('共 2 章');
});

test('a reading plan follows the real catalog, including reviews', () => {
  const days = readingPlan('三天读完《庄子》', [book], findChapter('《庄子》', [book]));
  expect(days.map((d) => d.chapter)).toEqual([...book.chapters, book.chapters[0]]);
  expect(days[2].task).toContain('复读');
  expect(() => readingPlan('32天', [book])).toThrow('31 天');
});

test('tool suggestions reference the fixed catalog, never arbitrary destinations', () => {
  expect(suggest('第一次来 newmaybe，带我逛逛。')).toHaveLength(6);
  expect(suggest('想安静地写作')).toContain('writer');
  expect(
    finish('正文\n[[tool:writer]][[tool:constructor]][[tool:bad]][[tool:writer]]', {}),
  ).toMatchObject({ text: '正文', tools: ['writer'] });
  expect(originLink('https://newmaybe.com.example.org/')).toBeUndefined();
});

test('follow-up edits reuse the selected wording and draft handoffs are editable', async () => {
  const first = await prepare('给朋友做一张卡片', thread, works, [book], false);
  const variants = finish('一帆风顺\n平安喜乐\n山水有相逢', first.result);
  const next: Thread = {
    ...thread,
    messages: [{ id: 'r', role: 'assistant', timestamp: '', ...variants }],
  };
  const edit = await prepare('第二个，换成竹青色', next, works, [book], false);
  expect(edit.result.print).toMatchObject({ text: '平安喜乐', theme: 'bamboo', kind: 'card' });
  const post = await prepare('把上面这段投稿', next, works, [book], false);
  expect(post.result.manuscript).toBe('一帆风顺');
  const raw = await prepare('我要投稿：小楼听雨，写一张卡片。', thread, works, [book], false);
  expect(raw.result.tools).toEqual(['submit', 'club']);
  expect(raw.result.manuscript).toBe('小楼听雨，写一张卡片。');
  expect(raw.result.print).toBeUndefined();
  expect(raw.answer).toContain('确认');
});

test('a comparison can use both published issues and stays grounded on a follow-up', async () => {
  const issues = works.map((w, i) => ({
    slug: 'issue-00' + (i + 1),
    title: w.title,
    sourcePost: String(i),
    description: '简介',
  }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ issues, articles: [] })),
  );
  const first = await prepare('比较第一期和第二期', thread, works, [book], false);
  expect(first.answer).toBeUndefined();
  expect(first.result.references).toHaveLength(2);
  const next: Thread = {
    ...thread,
    messages: [{ id: 'r', role: 'assistant', timestamp: '', text: '解读', ...first.result }],
  };
  const follow = await prepare('这两期的结尾哪里不同？', next, works, [book], false);
  expect(follow.prompt).toContain(works[0].content);
  expect(follow.prompt).toContain(works[1].content);
  expect(follow.result.references?.[1].url).toMatch(/featured\/issue-002$/);
});
