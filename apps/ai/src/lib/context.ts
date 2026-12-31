// Note: see .agents/notes/implemented/2026-12-31-ai-garden-context.md
import { AI_MAX_TOTAL_CHARS, AI_MAX_BODY_BYTES } from '@newmaybe/ai-client';
import type { Message, Thread } from '../types';
import { extractKeywords } from '../utils/rag';

const resetTopic = /^(?:换个话题|换个问题|先不聊这个|忘掉上面|重新开始|另一个问题)/;
const ordinal = /第([一二三四1234])(?:首|篇|部|本|个作品)/;
const references =
  /这[两几首篇部些本段句期]|上[一面]篇|它[的们]?|其中|刚才|结尾|开头|接着|还有呢|继续读|作者|类似|相似|再推荐|关联|下一篇|前者|后者|首句|末句|收尾|意象|前面那|换个角度|再说说|为什么呢|^继续[。？!！]?$/;
const plural = /两[首篇部本期]|几[首篇部本期]|它们|前者|后者|这[些几]|比较|对比/;

export function previousSources(q: string, thread: Thread) {
  if (resetTopic.test(q)) return [];
  if (
    /帮我写|写一|翻译|润色|改写/.test(q) &&
    !/这[两几首篇段句]|上面|刚才|原文|其中|第[一二三四1-4]|前者|后者/.test(q)
  )
    return [];
  const position = q.match(ordinal)?.[1];
  if (!position && !references.test(q)) return [];
  const revisit = /刚才|前面那|上面那|回到/.test(q);
  const group = !!position || plural.test(q);
  let latest: string[] = [];
  for (const msg of thread.messages.slice(-24).reverse()) {
    if (msg.failed) continue;
    if (msg.role === 'user') {
      if (resetTopic.test(msg.text)) break;
      continue;
    }
    const ids = (msg.references ?? []).flatMap((r) => (r.id ? [r.id] : []));
    if (!ids.length) {
      if (!revisit) break;
      continue;
    }
    if (!latest.length) latest = ids;
    if (!group || ids.length > 1) {
      if (ids.some((id) => latest.includes(id))) latest = ids;
      break;
    }
    if (!ids.some((id) => latest.includes(id))) break;
  }
  if (latest.length) {
    const index = position
      ? '一二三四1234'.indexOf(position) % 4
      : /前者/.test(q)
        ? 0
        : /后者/.test(q)
          ? 1
          : -1;
    if (index >= 0 && !/比较|对比|[和与及、]第/.test(q)) return latest.slice(index, index + 1);
  }
  return latest;
}

export function toolQuestion(q: string) {
  return (
    /图谱|数字花园|创作工坊|实验室|禅意写作/.test(q) &&
    /怎么用|区别|有什么用|有什么功能|怎么选|在哪里|入口|带我去|如何使用/.test(q) &&
    !/《|“|原文|文章|作品|共读|关联|比较.*诗/.test(q)
  );
}

export function needsWorks(q: string, thread: Thread) {
  if (toolQuestion(q)) return false;
  if (
    thread.pins.length ||
    previousSources(q, thread).some((id) => !/^(study|issue|club)\//.test(id))
  )
    return true;
  if (
    /翻译|润色|改写|点评|写(?:一|两|几|首|段|篇|封)/.test(q) &&
    !/《|林的|\bLin\b|站内|共读|参考|原文|出自|出处/.test(q)
  )
    return false;
  return /《|“|林的|林写|\bLin\b|出处|出自|共读|诗|站内|作品|花园|雅集|文章|原文|哪篇|一期一文|第[一二\d]+期|图谱|慢阅读|拾遗|散文|随笔/i.test(
    q,
  );
}

function recall(reply: Message) {
  if (reply.print)
    return [
      reply.print.text,
      ...(reply.print.options ?? []).filter((s) => s !== reply.print?.text),
    ].join('\n');
  const sources = reply.references?.map(({ title }) => '《' + title + '》').join('、');
  const plan = reply.days
    ?.map(
      (day, i) =>
        '第' +
        (i + 1) +
        '天 ' +
        day.title +
        ' ' +
        day.chapter +
        (day.done ? '（已读）' : '') +
        ' ' +
        day.task,
    )
    .join('\n');
  return [reply.text, sources, plan].filter(Boolean).join('\n');
}

function shorten(text: string, limit: number) {
  if (text.length <= limit) return text;
  const start = Math.floor((limit - 3) / 2);
  return (
    text.slice(0, start).replace(/[\uD800-\uDBFF]$/, '') +
    '\n…\n' +
    text.slice(-start).replace(/^[\uDC00-\uDFFF]/, '')
  );
}

// Spend the remaining free budget on complete exchanges. Never promote user text to system rules.
export function gardenMessages(prompt: string, history: Message[], question: string, free = true) {
  const top = { role: 'system' as const, content: prompt };
  const tail = { role: 'user' as const, content: question };
  const turns: { user: string; reply: string; rank: number; index: number }[] = [];
  // Segmenters can split uncommon Chinese names into individual characters.
  const names = Array.from(question.matchAll(/(?=([\u4e00-\u9fff]{3}))/g), (m) => m[1]);
  const keywords = [
    ...new Set([
      ...names.slice(0, 8),
      ...extractKeywords(question)
        .filter((k) => k.length >= 2)
        .slice(0, 8),
    ]),
  ];
  if (!resetTopic.test(question)) {
    for (let i = history.length - 1; i > 0; i--) {
      const reply = history[i];
      const user = history[i - 1];
      if (
        reply.role !== 'assistant' ||
        user.role !== 'user' ||
        reply.failed ||
        reply.manuscript !== undefined
      )
        continue;
      if (!user.text.trim() || !reply.text.trim()) continue;
      const content = recall(reply);
      const anchor =
        /记住|请一直|接下来都|下文都|以后都|请始终|我叫|我的名字|我的偏好|我的要求/.test(user.text);
      const matches = keywords.filter((k) => user.text.includes(k) || content.includes(k)).length;
      const rank = turns.length === 0 ? 100 : anchor ? 80 : turns.length === 1 ? 70 : matches;
      turns.push({ user: user.text, reply: content, rank, index: i });
      if (resetTopic.test(user.text) || turns.length === 60) break;
    }
  }
  let remaining = (free ? AI_MAX_TOTAL_CHARS : 24000) - prompt.length - question.length;
  const chosen: typeof turns = [];
  for (const turn of turns.sort((a, b) => b.rank - a.rank)) {
    if (chosen.length === 12 || remaining < 80) break;
    const budget = Math.min(
      remaining,
      free && turns.length > chosen.length + 1
        ? Math.max(300, Math.floor(remaining * 0.65))
        : remaining,
    );
    const userRoom = Math.max(Math.floor(budget * 0.45), budget - turn.reply.length);
    const user = shorten(turn.user, userRoom);
    const reply = shorten(turn.reply, budget - user.length);
    chosen.push({ ...turn, user, reply });
    remaining -= user.length + reply.length;
  }
  const messages = () => [
    top,
    ...chosen
      .slice()
      .sort((a, b) => a.index - b.index)
      .flatMap((t) => [
        { role: 'user' as const, content: t.user },
        { role: 'assistant' as const, content: t.reply },
      ]),
    tail,
  ];
  if (free) {
    const fits = () =>
      new TextEncoder().encode(JSON.stringify({ mode: 'garden_chat', messages: messages() }))
        .length <= AI_MAX_BODY_BYTES;
    while (chosen.length && !fits()) chosen.pop();
    if (remaining < 0 || !fits()) throw Error('这段文字太长，请分段发送或在设置中使用自己的模型。');
  }
  return messages();
}
