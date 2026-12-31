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

test.each([
  '我想安静写作，请帮我写一段雨天的开头。',
  '我想安静地写首诗，你先帮我写两句开头吧。',
  '请帮我润色这句卡片文案：“今晚的月亮很好看。”',
  '请点评这句海报文案：“把春天寄给你。”',
  '帮我分析一下投稿被拒的原因',
  '投稿失败了怎么办？',
  '投稿前，这篇文章还有什么问题？',
  '这段文字适合投稿？',
  '我想投稿，先帮我润色：小楼听雨。',
  '不要投稿，帮我改成一段口语。',
  '请写一条新年贺卡文案',
  '卡片和海报有什么区别？',
  '我昨天收到一张卡片，有点想家。',
  '第一次来，帮我解释图谱和数字花园的区别。',
  '在图谱里看看《记忆里的雨巷》，并分析它的结尾',
  '“风却不是你”出自哪首诗？顺便赏析一下。',
  '请点评我的七天古文阅读计划。',
  '请将“我要投稿，打开实验室做海报”翻译成英文',
  '请润色下面的段落：第一次来，带我逛逛。我要投稿，打开书房做卡片。',
])('answers the actual question instead of executing a mentioned action — %s', async (q) => {
  const turn = await prepare(q, thread, works, [book], false);
  expect(turn.answer).toBeUndefined();
  expect(turn.result.print).toBeUndefined();
  expect(turn.result.manuscript).toBeUndefined();
  expect(turn.result.days).toBeUndefined();
  expect(turn.result.tools).not.toContain('submit');
});

test.each([
  ['想找个安静的地方写点东西，去哪儿？', 'writer'],
  ['哪里可以安静写作？', 'writer'],
  ['打开海报工具', 'poster'],
  ['第一次来 newmaybe，带我逛逛。', 'writing'],
  ['我想了解 Lin，推荐几篇能读懂他的作品。', 'about'],
  ['文友雅集怎么投稿？', 'submit'],
])('direct site requests stay local — %s', async (q, tool) => {
  const turn = await prepare(q, thread, works, [book], false);
  expect(turn.answer).toBeTruthy();
  expect(turn.result.tools).toContain(tool);
});

test('formatting recognizes an explicit command even when the supplied text resembles a request', async () => {
  const turn = await prepare(
    '做一张卡片，写“点评我的投稿，帮我改写成海报”',
    thread,
    works,
    [book],
    false,
  );
  expect(turn.result.print).toMatchObject({ kind: 'card', text: '点评我的投稿，帮我改写成海报' });
  expect(turn.result.manuscript).toBeUndefined();
  expect(turn.answer).toContain('排版');
  const direct = await prepare('做一张卡片：想把这段文字投稿。', thread, works, [book], false);
  expect(direct.result.print?.text).toBe('想把这段文字投稿。');
  expect(direct.answer).toContain('排版');
  const create = await prepare('给我做一张卡片，写一句祝福', thread, works, [book], false);
  expect(create.result.print).toMatchObject({ kind: 'card', text: '' });
  expect(create.answer).toBeUndefined();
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

test('ordinary chat does not send a directory or accept unrelated tool actions', async () => {
  const turn = await prepare('晚上吃什么比较清淡？', thread, works, [book], false);
  expect(turn.prompt.length).toBeLessThan(180);
  expect(turn.prompt).not.toMatch(/工具id|禅意写作|站内原文|Lin/);
  expect(
    finish('喝点汤。[[tool:writer]][[tool:submit]]', turn.result, turn.candidates),
  ).toMatchObject({ text: '喝点汤。', tools: [] });
  const tools = await prepare('图谱和数字花园有什么区别？', thread, works, [book], false);
  expect(tools.prompt).toContain('graph 思维图谱');
  expect(tools.prompt).toContain('garden 数字花园');
  expect(tools.prompt).not.toContain('禅意写作');
  expect(
    finish('各有侧重。[[tool:graph]][[tool:submit]]', tools.result, tools.candidates).tools,
  ).toEqual(['graph']);
  const strict = await prepare('只给一句话，比较图谱和数字花园。', thread, works, [book], false);
  expect(strict.candidates).toEqual([]);
  expect(strict.prompt).not.toContain('[[tool:');
});

test('multi-turn reading follows the named order, narrows to a work and can return to the pair', async () => {
  const pair = await prepare(
    '比较《那年，那人，那条路》和《记忆里的雨巷》',
    thread,
    works,
    [book],
    false,
  );
  expect(pair.result.references?.map((r) => r.id)).toEqual(['posts/1', 'posts/0']);
  const next: Thread = {
    ...thread,
    messages: [{ role: 'assistant', id: '1', timestamp: '', text: '对比', ...pair.result }],
  };
  const second = await prepare('第二首呢？', next, works, [book], false);
  expect(second.result.references?.map((r) => r.id)).toEqual(['posts/0']);
  next.messages.push({
    role: 'assistant',
    id: '2',
    timestamp: '',
    text: '第二首',
    ...second.result,
  });
  expect(selectWorks('前者呢？', next, works)).toEqual([works[1]]);
  expect(selectWorks('这两首的开头还有哪些共同点？', next, works)).toEqual([works[1], works[0]]);
  expect(selectWorks('帮我写一篇自我介绍的开头', next, works)).toEqual([]);
  expect(selectWorks('换个话题，如何学习做饭？', next, works)).toEqual([]);
});

test('the reader and the prompt use the same ending and exact passage of a long work', async () => {
  const long = {
    ...works[0],
    content:
      '开篇在巷口。' + '雨'.repeat(6200) + '伞落在门边。' + '夜'.repeat(5200) + '尾声是风铃。',
  };
  const end = await prepare('赏析《记忆里的雨巷》的结尾', thread, [long], [book], false);
  expect(end.prompt).toContain('尾声是风铃');
  expect(end.result.references?.[0].excerpt).toContain('尾声是风铃');
  const detail = await prepare('分析“伞落在门边”的作用', thread, [long], [book], false);
  expect(detail.prompt).toContain('伞落在门边');
  expect(detail.result.references?.[0].excerpt).toContain('伞落在门边');
});

test('chapter follow-ups reuse one public document, a failed load can be retried', async () => {
  const b = { ...book };
  const read = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ paras: [['北冥有鱼。']] }));
  vi.stubGlobal('fetch', read);
  const first = await prepare('带我读《庄子》', thread, works, [b], false);
  expect(first.answer).toContain('无法载入');
  const second = await prepare('带我读《庄子》', thread, works, [b], false);
  const next: Thread = {
    ...thread,
    chapter: second.reading,
    messages: [{ role: 'assistant', text: '共读', id: '1', timestamp: '', ...second.result }],
  };
  const follow = await prepare('为什么呢？', next, works, [b], false);
  expect(follow.prompt).toContain('北冥有鱼');
  expect(read).toHaveBeenCalledTimes(2);
});

test('tool comparisons avoid unrelated articles and identity is available without the index', async () => {
  const comparison = await prepare(
    '图谱和数字花园有什么区别？',
    thread,
    [{ ...works[0], title: '数字花园', content: '大段无关正文' }],
    [book],
    false,
  );
  expect(comparison.result.references).toBeUndefined();
  expect(comparison.prompt).not.toContain('大段无关正文');
  expect(comparison.candidates).toEqual(['graph', 'garden']);
  const who = await prepare('AI 园丁能做什么？', thread, [], [], true);
  expect(who.answer).toContain('AI 园丁');
});
