import type { CollectionEntry } from 'astro:content';
import { localIsoDate } from '@newmaybe/content/authoring';
import { resolveSubdomain } from '@newmaybe/content/utils';
import {
  indexGarden,
  connectedPairs,
  pairKey,
  parsePublicGarden,
  type Work,
  type Garden,
  type Trail,
  type Relation,
} from './graph-index';

export type Source =
  | CollectionEntry<'posts'>
  | CollectionEntry<'notes'>
  | CollectionEntry<'memories'>
  | CollectionEntry<'fragments'>
  | CollectionEntry<'excerpts'>;
export interface Edition {
  chapters?: Record<string, number>;
  trails: Trail[];
  relations: Relation[];
  picks: Record<string, { title?: string; quote?: string }>;
}
const main = 'https://newmaybe.com';
function bodyOf(raw: string) {
  return raw
    .replace(/^#{1,6}\s.*$|^---\s*$/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\*\*|__|[\x60]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function excerpt(text: string) {
  if (text.length <= 105) return text;
  const paragraph = text.split('\n\n')[0];
  if (paragraph.length >= 35 && paragraph.length <= 105) return paragraph;
  const line = text.slice(0, 100);
  const end = Math.max(...['。', '？', '！'].map((x) => line.lastIndexOf(x)));
  return end > 34 ? line.slice(0, end + 1).trim() : [...text].slice(0, 96).join('') + '…';
}
const paths = {
  posts: '/writing/',
  notes: '/notes/',
  memories: '/memory/',
  excerpts: '/excerpts/#',
  fragments: '/fragments/#',
};
function project(s: Source, body: string, pick?: Edition['picks'][string]): Work {
  const group = s.collection,
    id = group + '/' + s.id;
  const preview = pick?.quote || excerpt(body);
  const short =
    pick?.title || [...body.split(/[，。；！？,\n]/)[0]].slice(0, 12).join('') || '未题';
  const base = {
    group,
    id,
    preview,
    excerpted: body !== preview,
    date: localIsoDate(s.data.pubDate),
    tags: [],
    url: resolveSubdomain(
      main + paths[group] + s.id + (['excerpts', 'fragments'].includes(group) ? '' : '/'),
      import.meta.env.DEV,
    ),
  };
  switch (s.collection) {
    case 'posts':
      return {
        ...base,
        kind: s.data.category,
        title: s.data.title,
        minutes: s.data.readingTime,
        updated: s.data.updatedDate && localIsoDate(s.data.updatedDate),
      };
    case 'fragments':
      return { ...base, kind: '念头', title: short, location: s.data.location, mood: s.data.mood };
    case 'excerpts':
      return {
        ...base,
        kind: '拾遗',
        title: short,
        author: s.data.author,
        source: s.data.source ? '《' + s.data.source.replace(/^《+|》+$/g, '') + '》' : undefined,
        comment: s.data.comment,
        tags: s.data.tags || [],
      };
    case 'notes':
      return {
        ...base,
        kind: '笔记',
        title: s.data.title,
        stage: { bud: '成长', sprout: '萌芽', evergreen: '常青' }[s.data.stage],
        tags: s.data.tags || [],
        updated: s.data.updatedDate && localIsoDate(s.data.updatedDate),
      };
    case 'memories':
      return {
        ...base,
        kind: '记忆',
        title: s.data.title,
        version: s.data.version,
        tags: [s.data.category],
        updated: s.data.updatedDate && localIsoDate(s.data.updatedDate),
      };
  }
}
// Note: see .agents/notes/implemented/2026-12-30-graph-reading.md
export function compileGarden(entries: Source[], edition: Edition) {
  const data: Garden = { nodes: [], links: [], relations: [], trails: [] };
  const warnings: string[] = [];
  const bodies = new Map<string, string>();
  const stale = new Set<string>();
  const visible = entries.filter((e) => !e.data.draft);
  for (const s of visible) {
    const id = s.collection + '/' + s.id;
    const body = bodyOf(s.body || '');
    const pick = edition.picks[id];
    if (pick?.quote && !body.includes(pick.quote)) {
      warnings.push('摘句已变更 ' + id);
      stale.add(id);
    }
    const node = project(s, body, stale.has(id) ? undefined : pick);
    if (s.collection === 'excerpts' && edition.chapters?.[id] !== undefined)
      node.chapter = edition.chapters[id];
    bodies.set(id, body);
    data.nodes.push(node);
  }
  for (const s of visible) {
    const source = s.collection + '/' + s.id;
    for (const target of new Set(s.data.connections)) {
      if (source !== target && bodies.has(target)) data.links.push({ source, target });
      else warnings.push('失效关联 ' + source + ' → ' + target);
    }
  }
  const { pairs } = indexGarden(data);
  const accepted = new Set<string>();
  for (const r of edition.relations) {
    const key = pairKey(r.a, r.b);
    if (
      !pairs.has(key) ||
      stale.has(r.a) ||
      stale.has(r.b) ||
      accepted.has(key) ||
      !bodies.get(r.a)?.includes(r.anchors[0]) ||
      !bodies.get(r.b)?.includes(r.anchors[1])
    ) {
      warnings.push('跳过对读 ' + key);
      continue;
    }
    data.relations.push(r);
    accepted.add(key);
  }
  for (const t of edition.trails) {
    if (
      connectedPairs(t).some(([a, b]) => !accepted.has(pairKey(a, b))) ||
      (t.ending &&
        (!pairs.has(pairKey(t.stops.at(-1)!.id, t.ending.next)) ||
          t.ending.lines.some((l) => !bodies.get(l.id)?.includes(l.quote))))
    ) {
      warnings.push('暂停路线 ' + t.slug);
      continue;
    }
    data.trails.push(t);
  }
  const index = parsePublicGarden(data);
  return { data, warnings, index };
}
