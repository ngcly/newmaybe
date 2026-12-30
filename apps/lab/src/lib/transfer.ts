import { resolveSubdomainBrowser } from '@newmaybe/content/utils';
import { parseCitation, type Citation } from '@newmaybe/content/citation';
export const limit = 16000;
export const places = {
  manuscript: ['带到工坊写原稿', 'https://studio.newmaybe.com/?tab=manuscript'],
  card: ['制作卡片', 'https://studio.newmaybe.com/?tab=card'],
  poster: ['制作海报', 'https://studio.newmaybe.com/?tab=poster'],
  graph: ['添加到思维沙盒', 'https://graph.newmaybe.com/'],
  ai: ['交给 AI 园丁', 'https://ai.newmaybe.com/'],
} as const;
export type Target = keyof typeof places;
export function outbound(dest: Target, text: string, source?: Citation) {
  const hash = new URLSearchParams({ draft: text });
  const citation = source && parseCitation(JSON.stringify(source));
  if (citation && ['card', 'poster', 'manuscript'].includes(dest))
    hash.set('citation', JSON.stringify(citation));
  return resolveSubdomainBrowser(places[dest][1]) + '#' + hash;
}
export function incoming(url: URL): { prompt?: string; body?: string; warning?: string } {
  if (url.searchParams.has('draft') || url.searchParams.has('prompt'))
    return { warning: '请把文字直接粘贴到稿纸，旧的查询链接已停用。' };
  const hash = url.hash.slice(1);
  const bad = { warning: '来稿链接不完整或格式不符，请改用粘贴。' };
  if (!hash) return {};
  try {
    decodeURIComponent(hash);
  } catch {
    return bad;
  }
  const h = new URLSearchParams(hash);
  if (
    [...h.keys()].some((k) => !['prompt', 'draft', 'theme'].includes(k) || h.getAll(k).length !== 1)
  )
    return bad;
  const prompt = h.get('prompt'),
    body = h.get('draft');
  if ((prompt !== null && !prompt.trim()) || (body !== null && !body.trim())) return bad;
  return { prompt: prompt ?? undefined, body: body ?? undefined };
}
const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh', { granularity: 'grapheme' })
    : undefined;
export const graphemes = (text: string) =>
  segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
export const countWords = (text: string) =>
  graphemes(text).filter((c) => !/^[\s\p{P}]/u.test(c)).length;
