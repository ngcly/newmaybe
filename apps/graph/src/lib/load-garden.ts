import { getCollection } from 'astro:content';
import { compileGarden } from './build-garden';
import { edition } from '../data/trails';

export async function loadGarden(report = false) {
  const groups = await Promise.all([
    getCollection('posts'),
    getCollection('fragments'),
    getCollection('excerpts'),
    getCollection('notes'),
    getCollection('memories'),
  ]);
  const { data, warnings, index } = compileGarden(groups.flat(), edition);
  if (report) {
    if (warnings.length) console.warn('[graph] ' + warnings.join(' · '));
    const duplicates = data.nodes.filter(
      (n, i) => data.nodes.findIndex((m) => m.title === n.title) !== i,
    );
    const remaining = [...index.pairs]
      .filter(([k]) => !index.relations.has(k))
      .map(([, p]) => [p.source, p.target].map((id) => index.works.get(id)!.title).join(' ↔ '));
    console.info(
      '[graph] 独立篇目',
      index.singles.map((n) => n.title).join('、'),
      '同名',
      duplicates.map((n) => n.title).join('、') || '无',
      '待编关系',
      remaining.join('、'),
    );
  }
  return data;
}
