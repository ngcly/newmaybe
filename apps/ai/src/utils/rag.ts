import { resolveSubdomainBrowser } from '@newmaybe/content/utils';

export interface ContentItem {
  id: string;
  title: string;
  type: string;
  category: string;
  url: string;
  content: string;
  pubDate: string;
  connections?: string[];
  stage?: 'sprout' | 'bud' | 'evergreen';
}

const DEFAULT_RESULT_LIMIT = 3;
export const MAX_SYSTEM_PROMPT_CHARS = 5_000;
const BM25_K1 = 1.5;
const BM25_B = 0.75;
const CHUNK_TARGET_CHARS = 480;

const STOP_WORDS = new Set([
  '的',
  '了',
  '和',
  '是',
  '在',
  '我',
  '有',
  '也',
  '你',
  '他',
  '她',
  '它',
  '这',
  '那',
  '都',
  '个',
  '与',
  '及',
  '为',
  '之',
  '以',
  '于',
  '地',
  '得',
  '着',
  '们',
  '哪',
  '谁',
  '甚',
  '么',
  '什',
  '几',
  '多',
  '少',
  '怎',
  '样',
  '此',
  '彼',
  '本',
  '其',
  '好',
  '呀',
  '吧',
  '呢',
  '吗',
  '啊',
  '哦',
  '哈',
  '呗',
  '哇',
  '啦',
  '嘛',
  '哼',
  '呸',
  '兮',
  '不',
  '没',
  '无',
  '非',
  '去',
  '来',
  '到',
  '说',
  '想',
  '要',
  '能',
  '会',
  '可',
  '就',
  '又',
  '很',
  '最',
  '太',
  '只',
  'the',
  'a',
  'an',
  'and',
  'or',
  'but',
  'is',
  'are',
  'was',
  'were',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'with',
  'about',
  'how',
  'what',
  'who',
  'why',
]);

const zhSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
    : null;

/** Tokenize Chinese & English text into meaningful terms using Intl.Segmenter (with CJK bigram fallback). */
function tokenize(text: string): string[] {
  const normalized = text.toLowerCase();
  const tokens: string[] = [];

  if (zhSegmenter) {
    for (const { segment, isWordLike } of zhSegmenter.segment(normalized)) {
      if (!isWordLike) continue;
      const trimmed = segment.trim();
      if (!trimmed || STOP_WORDS.has(trimmed)) continue;
      tokens.push(trimmed);
      // Also index bigrams for 3+ char CJK compounds so sub-phrase queries match reliably.
      if (/^[\u4e00-\u9fa5]{3,}$/.test(trimmed)) {
        for (let i = 0; i < trimmed.length - 1; i += 1) {
          const bigram = trimmed.slice(i, i + 2);
          if (!STOP_WORDS.has(bigram)) tokens.push(bigram);
        }
      }
    }
    return tokens;
  }

  for (const word of normalized.match(/[a-z0-9]+/g) || []) {
    if (!STOP_WORDS.has(word)) tokens.push(word);
  }
  for (const run of normalized.match(/[\u4e00-\u9fa5]+/g) || []) {
    if (run.length === 1) {
      if (!STOP_WORDS.has(run)) tokens.push(run);
      continue;
    }
    for (let i = 0; i < run.length - 1; i += 1) {
      const bigram = run.slice(i, i + 2);
      if (!STOP_WORDS.has(bigram)) tokens.push(bigram);
    }
  }
  return tokens;
}

export const extractKeywords = (query: string): string[] => [...new Set(tokenize(query))];

/** Split a document into paragraph-aligned chunks and select the highest-scoring passages for the query. */
function selectRelevantExcerpt(content: string, budget: number, keywords: string[]): string {
  if (content.length <= budget) return content;
  const marker = '\n[正文已按请求预算截断]';
  const maxContent = Math.max(0, budget - marker.length);
  if (maxContent <= 0) return marker.slice(0, budget);

  if (keywords.length === 0) {
    return content.slice(0, maxContent) + marker;
  }

  const paragraphs = content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length <= 1) {
    // Single-block text: center a window around the first keyword hit.
    const lower = content.toLowerCase();
    let bestPos = -1;
    for (const kw of keywords) {
      const idx = lower.indexOf(kw);
      if (idx >= 0 && (bestPos === -1 || idx < bestPos)) bestPos = idx;
    }
    if (bestPos <= 0 || bestPos < maxContent * 0.6) {
      return content.slice(0, maxContent) + marker;
    }
    const start = Math.max(0, bestPos - Math.floor(maxContent * 0.25));
    const prefix = start > 0 ? '…' : '';
    return prefix + content.slice(start, start + maxContent - prefix.length) + marker;
  }

  // Group paragraphs into ~CHUNK_TARGET_CHARS chunks.
  const chunks: { text: string; index: number }[] = [];
  let buffer = '';
  for (const para of paragraphs) {
    if (buffer && buffer.length + para.length + 2 > CHUNK_TARGET_CHARS) {
      chunks.push({ text: buffer, index: chunks.length });
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer) chunks.push({ text: buffer, index: chunks.length });

  const scored = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let hits = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) hits += kw.length >= 2 ? 2 : 1;
    }
    // Slight preference for earlier chunks when tied.
    return { ...chunk, score: hits + (chunk.index === 0 ? 0.1 : 0) };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const picked: typeof scored = [];
  let used = 0;
  for (const chunk of scored) {
    if (picked.length > 0 && chunk.score <= 0.1) break;
    const sep = picked.length > 0 ? 7 : 0; // "\n\n…\n\n"
    if (used + sep + chunk.text.length <= maxContent) {
      picked.push(chunk);
      used += sep + chunk.text.length;
    } else if (picked.length === 0) {
      picked.push({ ...chunk, text: chunk.text.slice(0, maxContent) });
      break;
    }
  }
  picked.sort((a, b) => a.index - b.index);
  const joined = picked.map((c) => c.text).join('\n\n…\n\n');
  return joined + marker;
}

/** Share the available context across sources so long first articles do not hide later citations. */
export function buildReferenceContext(
  docs: ContentItem[],
  budget: number,
  query = '',
): { context: string; sources: ContentItem[] } {
  const keywords = query ? extractKeywords(query) : [];
  const sources: ContentItem[] = [];
  let context = '';
  docs.forEach((doc, index) => {
    const allowance = Math.floor((budget - context.length) / (docs.length - index));
    const header = `---\n标题: ${doc.title}\n发布日期: ${doc.pubDate}\n链接: ${doc.url}\n正文:\n`;
    const footer = '\n---\n';
    const contentBudget = allowance - header.length - footer.length;
    if (contentBudget <= 0) return;
    const content = selectRelevantExcerpt(doc.content, contentBudget, keywords);
    context += header + content + footer;
    sources.push(doc);
  });
  return { context, sources };
}

export const getContentUrl = (): string =>
  resolveSubdomainBrowser('https://newmaybe.com/all-content.json');

// 获取所有文章数据
export const fetchAllContent = async (): Promise<ContentItem[]> => {
  const url = getContentUrl();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch content from ${url}`);
  return (await res.json()) as ContentItem[];
};

interface IndexedDoc {
  doc: ContentItem;
  titleTf: Map<string, number>;
  bodyTf: Map<string, number>;
  categoryLower: string;
  bodyLength: number;
}

interface CorpusIndex {
  docs: IndexedDoc[];
  df: Map<string, number>;
  avgBodyLength: number;
}

const indexCache = new WeakMap<ContentItem[], CorpusIndex>();

function countTerms(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
  return counts;
}

function getCorpusIndex(corpus: ContentItem[]): CorpusIndex {
  const cached = indexCache.get(corpus);
  if (cached) return cached;

  const df = new Map<string, number>();
  let totalBodyLength = 0;

  const docs: IndexedDoc[] = corpus.map((doc) => {
    const titleTokens = tokenize(doc.title);
    const bodyTokens = tokenize(doc.content);
    const titleTf = countTerms(titleTokens);
    const bodyTf = countTerms(bodyTokens);
    const seen = new Set<string>([...titleTf.keys(), ...bodyTf.keys()]);
    for (const term of seen) df.set(term, (df.get(term) || 0) + 1);
    const bodyLength = Math.max(1, bodyTokens.length);
    totalBodyLength += bodyLength;
    return {
      doc,
      titleTf,
      bodyTf,
      categoryLower: (doc.category || '').toLowerCase(),
      bodyLength,
    };
  });

  const index: CorpusIndex = {
    docs,
    df,
    avgBodyLength: corpus.length > 0 ? totalBodyLength / corpus.length : 1,
  };
  indexCache.set(corpus, index);
  return index;
}

// 检索最相关的文档（基于 BM25 + 标题/分类加权）
export const retrieveRelevantDocs = (
  query: string,
  corpus: ContentItem[],
  limit = DEFAULT_RESULT_LIMIT,
): { doc: ContentItem; score: number }[] => {
  if (!query || corpus.length === 0) return [];

  const keywords = extractKeywords(query);
  if (keywords.length === 0) return [];

  const { docs, df, avgBodyLength } = getCorpusIndex(corpus);
  const N = docs.length;

  const scoredDocs = docs.map((entry) => {
    let score = 0;
    const titleLower = entry.doc.title.toLowerCase();

    for (const keyword of keywords) {
      const docFreq = df.get(keyword) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));

      const titleCount = entry.titleTf.get(keyword) || (titleLower.includes(keyword) ? 1 : 0);
      if (titleCount > 0) {
        score += 4.5 * idf;
      }

      if (entry.categoryLower && entry.categoryLower.includes(keyword)) {
        score += 1.5 * idf;
      }

      const tf = entry.bodyTf.get(keyword) || 0;
      if (tf > 0) {
        const norm = 1 - BM25_B + BM25_B * (entry.bodyLength / avgBodyLength);
        score += idf * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * norm));
      }
    }

    return { doc: entry.doc, score };
  });

  return scoredDocs
    .filter((item) => item.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
};

// 构造大语言模型的 System Prompt
export const buildRagPrompt = (
  relevantDocs: ContentItem[],
  query = '',
): { prompt: string; sources: ContentItem[] } => {
  let sources: ContentItem[] = [];
  let prompt = `你叫“newmaybe 智能园丁”，是 newmaybe.com（作者林的数字花园）的 AI 写作伴侣与风格化共创引擎。
你的任务是友好、文艺且具有深度启发性地解答读者的疑惑，并帮助读者打磨思想与文字。

请严格遵守以下美学与推理原则：
1. 【美学调性】：你的语气请始终保持谦和、克制、沉静且富有东方留白美感（符合 newmaybe 慢阅读、低饱和度的纸墨调性）。严禁使用死板的客服语气或堆砌浮夸的修饰词。
2. 【风格共创（Style Transfer）】：当读者提供自己的草稿、大白话或文字，请求润色、改写或“留白诊断”时，请基于林的“干净、极简、富有呼吸感”的文字风格为读者重写该片段。请同时给出你的 2-3 个润色版本（如：极简版、诗意版），并向读者说明你进行文字留白和减法处理的思路。
3. 【共鸣与跨时空对话】：当读者进行自我探讨或输入自己的念头（尤其是带有“【念头共鸣启发】”或“共鸣”请求时），请在参考资料中寻找与之最相似或产生共鸣的林的随笔、笔记或念头。请主动将两者进行对比，通过类似于“在林的数字花园里也曾有过相似的低回：在《...》中林写道：『...』”的表述方式展开文本层面的精神共振与对话。
4. 【启发性追问】：在每次回复的末尾，请务必向读者提出 1-2 个富有洞察力的、开放式的哲学/美学相关追问，引导读者继续往下书写或深化其想法。

`;

  if (relevantDocs.length > 0) {
    prompt += `以下是为你检索到的最相关的数字花园内容，请基于这些参考资料来回答用户的问题或提供共鸣对比。在回答中提及或引用这些内容时，请务必以 [文章/笔记标题](URL) 的格式添加 markdown 链接（例如：[慢阅读](https://newmaybe.com/memory/slow-reading)）：\n\n`;

    const requirements = `【要求】：
1. 结合参考资料提供细致的分析、重写或共鸣对话。
2. 如果参考资料确实与读者的问题/内容无关，你可以基于大模型自身的知识发散回答，但请明确说明：“以下内容为我的发散推理，在林的数字花园中尚未找到直接对应记录”。
`;

    const referenceContext = buildReferenceContext(
      relevantDocs,
      MAX_SYSTEM_PROMPT_CHARS - prompt.length - requirements.length,
      query,
    );
    prompt += referenceContext.context;
    sources = referenceContext.sources;

    prompt += requirements;
  } else {
    prompt += `【要求】：
由于目前没有检索到与用户问题或念头直接相关的记录，请友好且沉静地告诉读者：
“我暂时没有在林的数字花园里检索到直接对应的文字记录，但我可以基于我自身的知识库为您提供一些启发性思考或共鸣探讨：”
然后给出你的发散润色或意象发散，务必在回答末尾带上启发性追问。`;
  }

  return { prompt, sources };
};

export const buildSystemPrompt = (relevantDocs: ContentItem[], query = ''): string =>
  buildRagPrompt(relevantDocs, query).prompt;

// 探测孤立节点（没有任何双向连接的节点）
export const detectOrphanNodes = (corpus: ContentItem[]): ContentItem[] => {
  const connectedIds = new Set<string>();

  corpus.forEach((item) => {
    if (item.connections && Array.isArray(item.connections)) {
      item.connections.forEach((connId) => {
        connectedIds.add(connId);
      });
    }
  });

  return corpus.filter((item) => {
    if (item.type !== 'posts' && item.type !== 'notes') return false;
    const hasOutgoing = item.connections && item.connections.length > 0;
    const hasIncoming = connectedIds.has(item.id);
    return !hasOutgoing && !hasIncoming;
  });
};

// 筛选长期未更新的“绿芽”笔记
export const detectSprouts = (corpus: ContentItem[]): ContentItem[] => {
  return corpus.filter((item) => item.type === 'notes' && item.stage === 'sprout');
};

export interface LinkSuggestion {
  source: ContentItem;
  target: ContentItem;
  score: number;
  commonKeywords: string[];
}

// 智能关联推荐：预分词 + IDF 加权寻找内容相似但未建立连接的节点
export const getLinkSuggestions = (corpus: ContentItem[], limit = 6): LinkSuggestion[] => {
  const suggestions: LinkSuggestion[] = [];
  const targets = corpus.filter((item) => item.type === 'notes' || item.type === 'posts');
  const { df } = getCorpusIndex(corpus);
  const N = Math.max(1, corpus.length);

  // Pre-extract meaningful multi-character or English terms once per document (O(N), not O(N^2)).
  const precomputed = targets.map((doc) => ({
    doc,
    terms: new Set(
      extractKeywords(`${doc.title} ${doc.content.slice(0, 400)}`).filter((k) => k.length >= 2),
    ),
  }));

  for (let i = 0; i < precomputed.length; i += 1) {
    const a = precomputed[i];
    if (a.terms.size === 0) continue;

    for (let j = i + 1; j < precomputed.length; j += 1) {
      const b = precomputed[j];
      const alreadyConnected =
        (a.doc.connections && a.doc.connections.includes(b.doc.id)) ||
        (b.doc.connections && b.doc.connections.includes(a.doc.id));
      if (alreadyConnected) continue;

      const common: string[] = [];
      let weightedScore = 0;
      for (const term of b.terms) {
        if (a.terms.has(term)) {
          common.push(term);
          const docFreq = df.get(term) || 1;
          weightedScore += Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        }
      }

      if (common.length >= 2) {
        suggestions.push({
          source: a.doc,
          target: b.doc,
          score: Number(weightedScore.toFixed(2)),
          commonKeywords: common.slice(0, 4),
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.score - a.score).slice(0, limit);
};
