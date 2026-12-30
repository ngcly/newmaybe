import { indexGarden, type GardenIndex } from './graph-index';
export function yearsOf(index: GardenIndex) {
  return [...new Set(index.nodes.map((n) => n.date.slice(0, 4)))].sort();
}
export function through(index: GardenIndex, year?: string) {
  if (!year || !yearsOf(index).includes(year)) return index;
  const nodes = index.nodes.filter((n) => n.date.slice(0, 4) <= year);
  const ids = new Set(nodes.map((n) => n.id));
  const links = index.links.filter((l) => ids.has(l.source) && ids.has(l.target));
  const relations = [...index.relations.values()].filter((r) => ids.has(r.a) && ids.has(r.b));
  // Routes are editorial guides into the full index. Following one suspends the cutoff.
  return indexGarden({ nodes, links, relations, trails: index.trails });
}
export function readingMap(index: GardenIndex) {
  const nodes = [...index.nodes]
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .map(({ id, group, title, url, date }) => ({
      id,
      group,
      title,
      url,
      day: index.pairs.size ? undefined : date,
    }));
  return { nodes, links: [...index.pairs.values()] };
}
