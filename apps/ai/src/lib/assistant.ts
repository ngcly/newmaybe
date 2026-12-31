import { buildRagPrompt, exactMatches, retrieveRelevantDocs, type ContentItem } from '../utils/rag';
import { club, isTool, tools, type Tool } from './tools';
import { AI_MAX_TOTAL_CHARS } from '@newmaybe/ai-client';
import { promptFor } from './prompts';
import { previousSources, toolQuestion } from './context';
import { routeIntent } from './intent';
import { books, chapterDoc, findChapter, publicJson, readingPlan, type Book } from './library';
import type { Message, Thread, Reference, Print } from '../types';

const typeNames: Record<string, string> = {
  posts: '文章',
  notes: '笔记',
  memories: '记忆',
  fragments: '念头',
  excerpts: '拾遗',
};
function reference(doc: ContentItem, excerpt: string): Reference {
  return {
    type: typeNames[doc.type] ?? doc.type,
    title: doc.title,
    id: doc.id,
    url: doc.url,
    date: doc.author || doc.pubDate,
    excerpt,
  };
}
function byIds(ids: string[], data: ContentItem[]) {
  return ids.flatMap((id) => data.filter((d) => d.id === id));
}
export function selectWorks(q: string, thread: Thread, corpus: ContentItem[]) {
  if (toolQuestion(q)) return [];
  const exact = corpus.filter((doc) => exactMatches(q, doc));
  const pinned = byIds(thread.pins, corpus);
  const prior = byIds(previousSources(q, thread), corpus);
  // A comparison keeps the order in which the reader named the works.
  const position = (doc: ContentItem) => (q.includes(doc.title) ? q.indexOf(doc.title) : Infinity);
  exact.sort((a, b) => position(a) - position(b));
  let docs = Array.from(new Set([...exact, ...pinned]));
  if (
    !exact.length &&
    prior.length &&
    (!pinned.length || prior.every((doc) => pinned.includes(doc)))
  ) {
    docs = prior;
  }
  if (docs.length && /类似|关联|相似|再推荐|下一篇/.test(q)) {
    const related = byIds(
      docs.flatMap((d) => d.connections ?? []),
      corpus,
    );
    docs = Array.from(new Set([...docs, ...related]));
  }
  if (docs.length) return docs.slice(0, 4);
  if (
    /写.*(?:诗|文案|随笔|散文)|翻译|改写|仿写|润色/.test(q) &&
    !/Lin|林的|参考|站内|原文|共读/i.test(q)
  )
    return [];
  if (
    !/林的|林写|\blin\b|站内|共读|共鸣|花园|诗句|诗歌|首诗|随笔|慢阅读|原文|出自|哪[首篇]|散文|推荐.*读|找.*(文章|写过)|写过|关于.*文章|文中|比较.*作品|拾遗|记忆里的|数字花园|对照旧作|换个角度/i.test(
      q,
    )
  )
    return [];
  return retrieveRelevantDocs(
    q,
    /(首诗|诗歌)/.test(q) ? corpus.filter((d) => d.category === '诗歌') : corpus,
    4,
  ).map((m) => m.doc);
}
interface PublicFeed {
  articles: { id: string; title: string; author: string; summary: string }[];
  issues: { slug: string; title: string; sourcePost: string; description: string }[];
}
async function community(q: string, data: ContentItem[], previousIds: string[]) {
  const feed: PublicFeed = await publicJson(club + '/api/reading');
  const issues = feed.issues.map((i) => ({
    id: 'issue/' + i.slug,
    title: i.title,
    url: club + '/featured/' + encodeURIComponent(i.slug),
    type: '一期一文',
    category: '精选',
    content: data.find((d) => d.id === 'posts/' + i.sourcePost)?.content ?? i.description,
    pubDate: '',
  }));
  const latest = feed.articles.map((a) => ({
    id: 'club/' + a.id,
    title: a.title,
    url: club + '/articles/' + encodeURIComponent(a.id),
    type: '雅集摘要',
    category: '雅集',
    author: a.author,
    pubDate: '',
    content: a.summary,
  }));
  const numbers = Array.from(q.matchAll(/第([一二\d]+)期/g), ([, num]) =>
    String(num === '一' ? 1 : num === '二' ? 2 : Number(num)).padStart(3, '0'),
  );
  if (numbers.length) return issues.filter((i) => numbers.some((num) => i.id.endsWith('-' + num)));
  if (previousIds.length) return byIds(previousIds, [...issues, ...latest]);
  return (/一期一文|精选/.test(q) ? issues : latest).slice(0, 4);
}
export interface Turn {
  answer?: string;
  prompt: string;
  candidates: Tool[];
  reading?: Thread['chapter'];
  result: Pick<Message, 'tools' | 'references' | 'print' | 'days' | 'manuscript'>;
}
export async function prepare(
  input: string,
  thread: Thread,
  corpus: ContentItem[],
  library: Book[],
  indexError: boolean,
): Promise<Turn> {
  const previous = thread.messages
    .slice()
    .reverse()
    .find((m) => m.role === 'assistant' && !m.failed);
  const priorPrint = previous?.print;
  const intent = routeIntent(input, priorPrint);
  const q = intent.query;
  const priorSources = toolQuestion(q) ? [] : previousSources(q, thread);
  const local = intent.kind !== 'answer';
  let print = intent.print;
  const result: Turn['result'] = {};
  if (
    /^(?:请问)?(?:你|AI\s*园丁)(?:是谁|能做(?:些)?什么|能帮我做(?:些)?什么)[?？。！! ]*$/i.test(
      q.trim(),
    )
  ) {
    return {
      answer:
        '我是 newmaybe 的 AI 园丁。你可以问我日常问题，发一段文字让我帮你改，或者挑一篇作品一起读。想找站内工具，直接说想做什么就好。',
      candidates: [],
      prompt: '',
      result: { tools: ['writing', 'writer', 'library'] },
    };
  }
  let actions = intent.tools;
  let docs =
    intent.kind === 'submit' || intent.kind === 'tour' ? [] : selectWorks(q, thread, corpus);
  let extra = /\blin\b|林写|林的|newmaybe|这个网站|本站/i.test(q)
    ? '关于页介绍 newmaybe 用来安放文字与念头，new 指空白中的可能，maybe 代表不必给出答案。作者 Lin 在这里写随笔、记录观察、保留未完成的想法。不要扮演 Lin 或编造他的个人信息。'
    : '';
  let answer: string | undefined;
  let reading: Thread['chapter'];
  const knownBook = library.some((b) => q.includes(b.title));
  const followChapter =
    thread.chapter &&
    !actions.includes('submit') &&
    !print &&
    intent.kind !== 'tour' &&
    (!thread.messages.length ||
      priorSources.some((id) => id.startsWith('study/')) ||
      /第.+[篇章回]|[上下]一[篇章回]|这[一部句话章节段篇本首里]|文中|原文|注释|释义|赏析|解读|^翻译一下|结尾|开头|最后一段|上一句|作者|继续读|一起读|接着读|[“「]/.test(
        q,
      ));
  const plan =
    local &&
    /计划|安排|每天|每日|打卡/.test(q) &&
    (knownBook ||
      /读书|阅读|读完|古文|古籍|古诗|唐诗|宋词|文言|研习|仿写|练笔/.test(q) ||
      (followChapter && /天|读|本书/.test(q)));
  const introduce =
    actions.includes('about') &&
    /推荐几篇|哪几|代表作/.test(q) &&
    !/《|赏析|解读|比较/.test(q) &&
    !thread.pins.length;
  if (introduce) {
    docs = byIds(
      [
        'posts/rainy_alley_remembered',
        'posts/that_year_that_person_that_road',
        'posts/two_years_of_longing',
      ],
      corpus,
    );
  }
  const useBook =
    followChapter ||
    knownBook ||
    plan ||
    /古文|古诗|古籍|《|书房|论语|庄子|逍遥游|唐诗|宋词|第.章/.test(q);
  const wantsOriginal = /出处|哪首|出自|找.*原文|读一读|打开|哪里写|给我原文|在哪篇/.test(q);
  if (
    useBook &&
    !print &&
    intent.kind !== 'submit' &&
    (!docs.length || followChapter || knownBook || plan)
  ) {
    const shelf = library.length ? library : await books().catch(() => []);
    if (!shelf.length && (plan || followChapter || /书房|古籍|庄子|论语/.test(q))) {
      actions = ['library', 'path'];
      if (local) answer = '书房目录暂时无法读取。可以直接打开书房，或稍后重试。';
      else extra += '书房目录暂时无法读取，请勿假称已经查到原文。';
    } else if (shelf.length) {
      const current = findChapter(
        q,
        shelf,
        followChapter || plan || knownBook ? thread.chapter : undefined,
      );
      if (plan && !current && /《[^》]+》/.test(q)) {
        actions = ['library'];
        extra += '书房目录里没有找到指定篇目。按一般阅读需求帮助用户规划，明确无法提供站内原文。';
      } else if (plan) {
        docs = [];
        if (current) reading = { id: current.book.id, index: current.index };
        result.days = readingPlan(q, shelf, current);
        answer =
          '这份' +
          result.days.length +
          '天研习计划已保存在本次对话中。打开篇目即可阅读，完成后勾选当天的练习。';
        actions = ['practice', 'writer'];
      } else if (current) {
        const { book, index } = current;
        reading = { id: book.id, index };
        actions = ['library', 'practice'];
        const doc = await chapterDoc(book, index).catch(() => undefined);
        if (doc) {
          docs = [doc, ...docs.filter((d) => thread.pins.includes(d.id))];
          if (
            local &&
            (/想读|读一|打开|共读|一起读|下一[章篇回]|上一[章篇回]|原文|带我读/.test(q) ||
              q === book.title)
          )
            answer = '《' + book.title + '》 · ' + book.chapters[index] + '\n\n' + book.how;
        } else {
          if (local) answer = '这章原文暂时无法载入，可以直接在书房阅读。';
          else extra += '这章原文暂时无法载入，请说明局限，不要猜测原文。';
          result.days = [
            {
              id: book.id,
              index,
              title: book.title,
              chapter: book.chapters[index],
              task: book.how,
            },
          ];
        }
      } else if (/书房|古籍|古诗|古文/.test(q))
        extra = '书房实际藏书有 ' + shelf.map((b) => b.title).join('、') + '。只推荐在列的书。';
    }
  }
  const followClub =
    docs.length || reading ? [] : priorSources.filter((id) => /^(issue|club)\//.test(id));
  if (
    !answer &&
    !print &&
    !actions.includes('submit') &&
    (followClub.length ||
      /一期一文|往期精选|第[一二\d]+期|(?:雅集|社区|文友).*(作品|最近|最新|推荐|文章)|(?:最新|推荐).*雅集/.test(
        q,
      ))
  ) {
    docs = await community(q, corpus, followClub).catch(() => []);
    if (!actions.length) actions = ['club', 'featured'];
    if (!docs.length) {
      if (local) answer = '暂时没有读到对应的公开篇目，可以前往雅集查看。';
      else extra += '本轮无法读取对应的公开篇目，请勿虚构作品内容。';
    } else if (local && !followClub.length) answer = '可以展开阅读片段，或打开原作。';
  }
  if (!answer && docs.length && wantsOriginal && local && docs.some((d) => exactMatches(q, d))) {
    const first = docs.find((d) => exactMatches(q, d))!;
    answer =
      '找到了，出自《' +
      first.title +
      '》。' +
      (first.pubDate ? '\n\n发布于 ' + first.pubDate + '。' : '');
  }
  if (
    !answer &&
    local &&
    actions.includes('graph') &&
    docs.length &&
    /看看|定位|打开|查看|图谱里|有哪些关联/.test(q)
  ) {
    answer = '展开作品可以查看原文片段，也可以在图谱里定位作品，沿连线继续阅读。';
  }
  if (!answer && intent.kind === 'tour') {
    answer =
      '想读点什么，可以从林的文章和文友雅集开始，沿图谱看看作品之间的联系。\n\n想动笔，去书房找范本，在禅意写作里起草，再把喜欢的一句做成卡片。';
  }
  if (intent.kind === 'submit') {
    result.manuscript =
      intent.manuscript ??
      (/上面|刚才|上一条|这段|这首|这篇/.test(q)
        ? (previous?.print?.text ?? previous?.text)
        : '') ??
      '';
    answer =
      '在「我的文稿」用邮箱验证码登录，设置笔名，新建或导入草稿。检查标题、正文和话题，确认后再提交审核。\n\n可以在下方「准备雅集草稿」里编辑正文。未经你确认，不会新建或提交文稿。';
  }
  if (
    !answer &&
    actions.includes('about') &&
    /了解\s*Lin|关于\s*Lin|Lin\s*是谁|作者是谁|建站|网站缘起/i.test(q) &&
    (!docs.length || introduce)
  ) {
    answer =
      'Lin 在 newmaybe 写随笔、记录观察，也把还没成形的念头留下来。站名里的 new 指向空白里的可能，maybe 给想法保留余地。\n\n可以从「关于 Lin」读起，或选一篇作品共读。';
  }
  if (!answer && intent.kind === 'navigate' && !docs.length)
    answer = actions.map((id) => tools[id][0] + ' · ' + tools[id][2]).join('\n');
  if (
    !answer &&
    local &&
    indexError &&
    (/\blin\b|原文|站内|出自|花园/i.test(q) || thread.pins.length) &&
    !docs.length &&
    !reading &&
    !print
  ) {
    actions = ['writing', 'about'];
    answer = '主站作品索引暂时无法读取。可以前往主站查找，或粘贴原文继续讨论。';
  }
  if (
    !local &&
    indexError &&
    !docs.length &&
    !reading &&
    !toolQuestion(q) &&
    (thread.pins.length || /站内|共读|原文|林的|\blin\b/i.test(q))
  )
    extra += '主站索引暂时不可用。涉及作品的判断请说明缺少材料，可请用户贴原文。';
  if (print) {
    if (!print.text && /这段|这句话|上面|刚才|上一条/.test(q) && previous)
      print = { ...print, text: priorPrint?.text ?? previous.text };
    if (print.text) answer = '已按你的文字排版。';
    else {
      answer = undefined;
      extra +=
        '请创作三条符合用户要求的独立短文案，每条单独一行，无需编号、引言或解释。如果只要一条，就只给这一条。';
    }
    result.print = print;
    actions = [];
  }
  result.tools = actions;
  const { instructions, candidates } = promptFor(input, q, extra, actions, !!print);
  const historyRoom = thread.messages.length ? 1200 : 0;
  const budget = Math.max(1000, AI_MAX_TOTAL_CHARS - input.length - historyRoom);
  const { prompt, sources, excerpts } = buildRagPrompt(docs, q, instructions, budget);
  if (sources.length) result.references = sources.map((doc, i) => reference(doc, excerpts[i]));
  return { answer, prompt, reading, result, candidates };
}

export function finish(text: string, result: Turn['result'], candidates?: Tool[]) {
  const suggested = Array.from(text.matchAll(/\[\[tool:(\w+)\]\]/g), (m) => m[1])
    .filter(isTool)
    .filter((id) => !candidates || candidates.includes(id))
    .slice(0, 3);
  const clean = text.replace(/\[\[tool:[^\]]*\]\]/g, '').trim();
  const actions: Tool[] = Array.from(new Set([...(result.tools ?? []), ...suggested]));
  if (result.print && !result.print.text) {
    const options = clean
      .split(/\n+/)
      .map((line) => line.replace(/^(?:[-*]|\d+[.、)])\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 3);
    const print: Print = { ...result.print, options, text: options[0] ?? '' };
    return { ...result, print, text: '挑一句喜欢的文案，也可以直接改字。' };
  }
  return { ...result, tools: actions, text: clean || '可以从下面的工具继续。' };
}
