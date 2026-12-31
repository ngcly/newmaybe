import { expect, test } from 'vitest';
import { fitMessagesToCharBudget } from '@newmaybe/ai-client';
import type { Message } from '../types';
import { gardenMessages, needsWorks } from './context';

function turn(question: string, text: string, material: Partial<Message> = {}): Message[] {
  return [
    { role: 'user', id: 'u', text: question, timestamp: '' },
    { role: 'assistant', id: 'a', text, timestamp: '', ...material },
  ];
}

test('keeps constraints, relevant details and the newest exchange in chronological pairs', () => {
  const history = [
    ...turn('记住我喜欢简短的句子。', '好的。'),
    ...turn('给松间书屋取个别名。', '松风。'),
    ...Array.from({ length: 18 }, (_, i) => turn('无关的题目' + i, '解释' + i)).flat(),
    ...turn('改成三字。', '松风阁。'),
    ...turn('失败消息', '报错', { failed: true }),
    ...turn('投稿：私人稿件', '请继续', { manuscript: '私人稿件' }),
    ...turn('停止了', '').slice(0, 1),
  ];
  const messages = gardenMessages('系统', history, '松间书屋的名字为什么这么选？');
  expect(messages.length).toBeLessThanOrEqual(26);
  expect(messages[1].content).toContain('记住');
  expect(messages[2].content).toBe('好的。');
  expect(messages[3].content).toContain('松间书屋');
  expect(messages.at(-2)?.content).toBe('松风阁。');
  expect(JSON.stringify(messages)).not.toMatch(/私人稿件|失败消息|报错|停止了/);
  expect(messages.slice(1).every((m, i) => m.role === (i % 2 ? 'assistant' : 'user'))).toBe(true);
  expect(gardenMessages('系统', history, '换个话题，想看电影')).toHaveLength(2);
  expect(
    gardenMessages('系统', [...history, ...turn('换个话题，想看电影', '哪部？')], '喜剧'),
  ).toHaveLength(4);
});

test('keeps the latest full question, both ends of a long answer and valid byte budgets', () => {
  const history = turn('问题', '开始' + '😀'.repeat(2500) + '收尾');
  const question = '正文'.repeat(1500) + '完整的问题';
  const messages = gardenMessages('资料'.repeat(1300), history, question);
  expect(messages.at(-1)?.content).toBe(question);
  expect(messages.at(-2)?.content).toMatch(/^开始[\s\S]+收尾$/);
  expect(messages.at(-2)?.content).not.toMatch(/[\uD800-\uDFFF]/u);
  expect(fitMessagesToCharBudget(messages)).toEqual(messages);
  expect(() => gardenMessages('系统', [], '\u0000'.repeat(6200))).toThrow('分段');
  expect(() => gardenMessages('系统', [], '文'.repeat(7001))).toThrow('分段');
  expect(gardenMessages('系统', [], '文'.repeat(8000), false).at(-1)?.content.length).toBe(8000);
});

test('preserves edited card copy, variants, and the actual progress of a reading plan', () => {
  const history = [
    ...turn('做卡片', '请挑选', {
      print: {
        kind: 'card',
        theme: 'paper',
        text: '选中的文字',
        options: ['选中的文字', '另一版'],
      },
    }),
    ...turn('读书计划', '计划', {
      days: [{ id: 'b', index: 0, title: '庄子', chapter: '逍遥游', task: '摘录', done: true }],
    }),
  ];
  const messages = gardenMessages('系统', history, '我已经读了什么？');
  expect(messages[2].content).toContain('选中的文字\n另一版');
  expect(messages[4].content).toContain('逍遥游（已读）');
});

test('an everyday edit can start while the public index loads', () => {
  const thread = { id: 't', updated: 0, pins: [], messages: [], draft: '' };
  expect(needsWorks('帮我润色这句：“山中有雨。”', thread)).toBe(false);
  expect(needsWorks('这句“山中有雨”出自哪里？', thread)).toBe(true);
  expect(needsWorks('它呢？', { ...thread, pins: ['posts/1'] })).toBe(true);
});
