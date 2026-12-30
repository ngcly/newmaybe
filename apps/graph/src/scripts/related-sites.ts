import { experimentFor } from '@newmaybe/content/lab';
import { resolveSubdomain, resolveSubdomainBrowser } from '@newmaybe/content/utils';
import type { Work } from '../lib/graph-index';
import { element, link } from './graph-ui';
const site = (name: 'study' | 'club') =>
  resolveSubdomain('https://' + name + '.newmaybe.com', import.meta.env.DEV);
async function publicJson(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('延伸阅读暂不可用');
  return response.json();
}
const normalize = (s: string) => s.replace(/[^\p{Script=Han}]/gu, '');
async function related(n: Work, signal: AbortSignal) {
  if (n.group === 'posts') {
    const feed = await publicJson(site('club') + '/api/reading', signal);
    const issue = feed.issues?.find(
      (item: { sourcePost: string }) => 'posts/' + item?.sourcePost === n.id,
    );
    if (
      typeof issue?.slug === 'string' &&
      /^[\w-]+$/.test(issue.slug) &&
      typeof issue.title === 'string'
    )
      return link(
        '文友雅集 · 一期一文《' + issue.title + '》 ↗',
        site('club') + '/featured/' + issue.slug,
      );
  }
  if (n.group === 'excerpts' && n.chapter !== undefined) {
    const index = n.chapter;
    const books = await publicJson(site('study') + '/library.json', signal);
    const book = books.find(
      (b: { id: string; title: string; author: string }) =>
        b.id === 'jinpingmei' && '《' + b.title + '》' === n.source && b.author === n.author,
    );
    if (!book?.chapters?.[index]) return;
    const chapter = await publicJson(
      site('study') + '/texts/' + book.id + '/' + index + '.json',
      signal,
    );
    const quote = normalize(n.preview);
    if (
      chapter.title !== book.chapters[index] ||
      quote.length < 10 ||
      !normalize(chapter.paras.flat().join('')).includes(quote)
    )
      return;
    return link(
      '林下书房 · ' + n.source + '第 ' + (index + 1) + ' 回 ↗',
      site('study') + '/book/' + book.id + '/read/' + index,
    );
  }
}
let pending: AbortController | undefined;
export function relatedSites(work?: Work) {
  const box = element('related-sites');
  box.replaceChildren();
  pending?.abort();
  if (!work) return;
  const experiment = experimentFor(work.id);
  if (experiment)
    box.append(
      link('来做这个实验 · ' + experiment.name + ' ↗', resolveSubdomainBrowser(experiment.url)),
    );
  const controller = new AbortController();
  pending = controller;
  const timer = setTimeout(() => controller.abort(), 5000);
  void related(work, controller.signal)
    .then((a) => {
      if (a && !controller.signal.aborted) box.append(a);
    })
    .catch(() => {
      /* Cross-site links are optional. Reading is local. */
    })
    .finally(() => clearTimeout(timer));
}
