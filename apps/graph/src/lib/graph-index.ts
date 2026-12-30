import * as z from 'zod/mini';

const text = z.string().check(z.minLength(1));
const work = z.object({
  id: text,
  title: text,
  group: z.enum(['posts', 'fragments', 'notes', 'memories', 'excerpts']),
  date: z.iso.date(),
  url: text,
  preview: text,
  excerpted: z.optional(z.boolean()),
  kind: text,
  tags: z.array(text),
  author: z.optional(text),
  source: z.optional(text),
  comment: z.optional(text),
  stage: z.optional(text),
  updated: z.optional(text),
  version: z.optional(text),
  mood: z.optional(text),
  location: z.optional(text),
  chapter: z.optional(z.number().check(z.int(), z.nonnegative())),
  minutes: z.optional(z.number()),
});
const relation = z.object({
  a: text,
  b: text,
  kind: z.enum(['回望', '呼应', '对照']),
  note: text,
  anchors: z.tuple([text, text]),
});
const stop = z.object({ id: text, guide: text });
const trail = z.object({
  slug: text,
  title: text,
  question: text,
  entry: text,
  stops: z.array(stop),
  branch: z.object({ from: text, id: text, guide: text }),
  ending: z.optional(z.object({ lines: z.array(z.object({ id: text, quote: text })), next: text })),
});
const garden = z.object({
  nodes: z.array(work),
  links: z.array(z.object({ source: text, target: text })),
  relations: z.array(relation),
  trails: z.array(trail),
});
export type Work = z.infer<typeof work>;
export type Trail = z.infer<typeof trail>;
export type Relation = z.infer<typeof relation>;
export type Garden = z.infer<typeof garden>;
export function pairKey(a: string, b: string) {
  return JSON.stringify([a, b].sort());
}
export function connectedPairs(t: Trail) {
  return [
    ...t.stops.slice(1).map(({ id }, i) => [t.stops[i].id, id]),
    [t.branch.from, t.branch.id],
  ];
}
export function inTrail(t: Trail, id: string) {
  return t.stops.some((s) => s.id === id) || t.branch.id === id;
}

export function indexGarden(data: Garden) {
  const works = new Map(data.nodes.map((n) => [n.id, n]));
  const rows = () => new Map(data.nodes.map((n) => [n.id, new Set<string>()]));
  const incoming = rows(),
    outgoing = rows(),
    neighbors = rows();
  const pairs = new Map<string, Garden['links'][number]>();
  for (const link of data.links) {
    const { source, target } = link;
    if (!works.has(source) || !works.has(target) || source === target) throw new Error('无效关联');
    outgoing.get(source)!.add(target);
    incoming.get(target)!.add(source);
    neighbors.get(source)!.add(target);
    neighbors.get(target)!.add(source);
    pairs.set(pairKey(source, target), link);
  }
  const relations = new Map(data.relations.map((r) => [pairKey(r.a, r.b), r]));
  const singles = data.nodes.filter((n) => !neighbors.get(n.id)!.size);
  const doubles = [...pairs.values()].filter(
    (p) => neighbors.get(p.source)!.size === 1 && neighbors.get(p.target)!.size === 1,
  );
  return { ...data, works, incoming, outgoing, neighbors, pairs, relations, singles, doubles };
}
export type GardenIndex = ReturnType<typeof indexGarden>;

// Only trusted public indexes can produce reading links. Sandbox files have their own parser.
export function parsePublicGarden(value: unknown) {
  const data = garden.parse(value);
  const index = indexGarden(data);
  if (
    index.works.size !== data.nodes.length ||
    data.nodes.some(
      (n) =>
        !n.id.startsWith(n.group + '/') ||
        !['https://newmaybe.com', 'http://localhost:4321'].includes(new URL(n.url).origin),
    )
  )
    throw new Error('无效作品');
  if (
    index.relations.size !== data.relations.length ||
    [...index.relations.keys()].some((k) => !index.pairs.has(k))
  )
    throw new Error('无效对读');
  const slugs = new Set<string>();
  for (const t of index.trails) {
    const ids = new Set(t.stops.map((s) => s.id));
    if (
      slugs.has(t.slug) ||
      ids.size !== t.stops.length ||
      ids.size < 3 ||
      ids.size > 5 ||
      !ids.has(t.entry) ||
      !ids.has(t.branch.from) ||
      ids.has(t.branch.id) ||
      connectedPairs(t).some(([a, b]) => !index.relations.has(pairKey(a, b))) ||
      (t.ending &&
        (!index.neighbors.get(t.stops.at(-1)!.id)?.has(t.ending.next) ||
          t.ending.lines.some((l) => !ids.has(l.id))))
    )
      throw new Error('无效路线');
    slugs.add(t.slug);
  }
  return index;
}

export interface Filters {
  query: string;
  kind: string;
  year: string;
  scope: string;
}
export const emptyFilters: Filters = { query: '', kind: '', year: '', scope: '' };
export function search(index: GardenIndex, filters: Filters) {
  const { kind, year, scope } = filters;
  const term = filters.query.trim().toLowerCase();
  const hits = [];
  for (const n of index.nodes) {
    const degree = index.neighbors.get(n.id)!.size;
    if (
      (kind && n.kind !== kind) ||
      (year && !n.date.startsWith(year)) ||
      (scope === 'single' && degree) ||
      (scope === 'linked' && !degree) ||
      (scope === 'double' && !index.doubles.some((p) => p.source === n.id || p.target === n.id))
    )
      continue;
    const fields = [
      n.title,
      n.preview,
      [n.author, n.source].filter(Boolean).join(' '),
      n.tags.join(' '),
      [n.mood, n.location, n.comment].filter(Boolean).join(' '),
    ];
    const field = fields.findIndex((s) => s.toLowerCase().includes(term));
    if (field < 0) continue;
    const rank = term && n.title.toLowerCase() === term ? -1 : field;
    hits.push({
      work: n,
      rank,
      match: term ? ['标题', '原句', '出处', '标签', '附注'][field] : '',
      value: fields[field],
    });
  }
  return hits.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.work.date.localeCompare(a.work.date) ||
      a.work.id.localeCompare(b.work.id),
  );
}
