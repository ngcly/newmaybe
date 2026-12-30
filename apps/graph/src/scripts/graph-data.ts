import type { GardenData, GraphNode, GraphLink } from './graph-types';

// Private JSON is an exchange format, independent of the public reading index.
export function parseGardenData(value: unknown): GardenData {
  if (!value || typeof value !== 'object') throw new Error('图谱必须为对象');
  const data = value as Record<string, unknown>;
  if (!Array.isArray(data.nodes) || !Array.isArray(data.links))
    throw new Error('图谱必须包含 nodes 和 links');
  if (data.nodes.length > 2000 || data.links.length > 10000) throw new Error('图谱过大');
  const ids = new Set<string>();
  const nodes: GraphNode[] = data.nodes.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw new Error('节点格式错误');
    const n = raw as Record<string, unknown>;
    if (
      typeof n.id !== 'string' ||
      !n.id.trim() ||
      n.id.length > 512 ||
      typeof n.title !== 'string' ||
      !n.title.trim() ||
      n.title.length > 100000 ||
      typeof n.group !== 'string' ||
      !n.group.trim() ||
      n.group.length > 80 ||
      ids.has(n.id)
    )
      throw new Error('节点字段缺失或 ID 重复');
    ids.add(n.id);
    let url = '';
    if (typeof n.url === 'string' && n.url) {
      if (n.url.length > 4096) throw new Error('链接过长');
      const parsed = new URL(n.url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
        throw new Error('节点链接必须为 HTTP(S)');
      url = parsed.href;
      if (url.length > 4096) throw new Error('链接过长');
    }
    return { id: n.id, title: n.title, group: n.group, url };
  });
  const links: GraphLink[] = data.links.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw new Error('连线格式错误');
    const l = raw as Record<string, unknown>;
    if (
      typeof l.source !== 'string' ||
      typeof l.target !== 'string' ||
      !ids.has(l.source) ||
      !ids.has(l.target)
    )
      throw new Error('连线引用不存在的节点');
    return { source: l.source, target: l.target };
  });
  return { nodes, links };
}
