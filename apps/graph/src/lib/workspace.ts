import * as z from 'zod/mini';
import type { GardenIndex, Trail } from './graph-index';
import { connectedPairs, pairKey } from './graph-index';
import { parseGardenData } from '../scripts/graph-data';
import { linkEndpointId, type GardenData, type GraphNode } from '../scripts/graph-types';

// Note: see .agents/notes/implemented/2026-12-30-graph-workspace.md
// Store a reference OR the user's material, never a copy of a public quote.
const key = z.string().check(z.minLength(1), z.maxLength(512));
const annotation = z.optional(z.string().check(z.maxLength(100000)));
const reference = z.strictObject({ id: key, sourceId: key, annotation });
const material = z.strictObject({
  id: key,
  title: z.string(),
  group: key,
  url: z.optional(z.string()),
  annotation,
});
const archive = z.strictObject({
  format: z.literal('newmaybe.graph.workspace'),
  version: z.literal(1),
  nodes: z.array(z.union([reference, material])).check(z.maxLength(2000)),
  links: z.array(z.strictObject({ source: key, target: key })).check(z.maxLength(10000)),
});
export type Archive = z.infer<typeof archive>;
export function backupOf(data: GardenData): Archive {
  return {
    format: 'newmaybe.graph.workspace',
    version: 1,
    nodes: data.nodes.map(({ id, title, group, url, sourceId, annotation }) =>
      sourceId ? { id, sourceId, annotation } : { id, title, group, url, annotation },
    ),
    links: data.links.map((l) => ({
      source: linkEndpointId(l.source),
      target: linkEndpointId(l.target),
    })),
  };
}
export function referenceNode(
  index: GardenIndex | undefined,
  sourceId: string,
  id = sourceId,
): GraphNode {
  const n = index?.works.get(sourceId);
  return n
    ? { id, sourceId, title: n.title, group: n.group, url: n.url }
    : { id, sourceId, title: index ? '原文不可用' : '原文暂未加载', group: 'unavailable' };
}
export function restoreArchive(value: unknown, index?: GardenIndex): GardenData {
  const saved = archive.parse(value);
  const seen = new Set<string>();
  const nodes = saved.nodes.map((n) => {
    if (!('sourceId' in n)) return n;
    if (
      !/^(posts|fragments|notes|excerpts|memories)\/[^\s#?]+$/.test(n.sourceId) ||
      seen.has(n.sourceId)
    )
      throw new Error('来源无效或重复');
    seen.add(n.sourceId);
    return referenceNode(index, n.sourceId, n.id);
  });
  const result = parseGardenData({ nodes, links: saved.links });
  result.nodes.forEach((n, i) => {
    const item = saved.nodes[i];
    if ('sourceId' in item) n.sourceId = item.sourceId;
    if (item.annotation) n.annotation = item.annotation;
  });
  return result;
}
export function templateOf(index: GardenIndex, trail?: Trail): GardenData {
  const ids = trail
    ? [...trail.stops, trail.branch].map((s) => s.id)
    : index.nodes.map((n) => n.id);
  const pairs = trail && new Set(connectedPairs(trail).map(([a, b]) => pairKey(a, b)));
  return {
    nodes: ids.map((id) => referenceNode(index, id)),
    links: index.links
      .filter((l) => !pairs || pairs.has(pairKey(l.source, l.target)))
      .map((l) => ({ ...l })),
  };
}
