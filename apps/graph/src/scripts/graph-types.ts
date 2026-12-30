import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3';

type GraphGroup = 'posts' | 'notes' | 'memories' | 'excerpts' | 'fragments' | string;

export interface GraphNode extends SimulationNodeDatum {
  id: string;
  title: string;
  group: GraphGroup;
  url?: string;
  day?: string;
  sourceId?: string;
  annotation?: string;
}

export interface GraphLink extends SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
}

export interface GardenData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export function linkEndpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.id;
}

export function linkEndpointCoord(endpoint: string | GraphNode, axis: 'x' | 'y'): number {
  return typeof endpoint === 'string' ? 0 : (endpoint[axis] ?? 0);
}

export function cloneGardenData(data: GardenData): GardenData {
  return {
    nodes: data.nodes.map((node) => ({ ...node })),
    links: data.links.map((link) => ({
      source: linkEndpointId(link.source),
      target: linkEndpointId(link.target),
    })),
  };
}

export function findNearestNodeInDirection(
  current: GraphNode,
  visibleNodes: GraphNode[],
  key: string,
): GraphNode | null {
  const axes: Record<string, [number, number]> = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };
  if (!axes[key]) return null;
  const [x, y] = axes[key];
  let nearest: GraphNode | null = null;
  let minDist = Infinity;
  for (const n of visibleNodes) {
    const dx = (n.x ?? 0) - (current.x ?? 0);
    const dy = (n.y ?? 0) - (current.y ?? 0);
    const forward = dx * x + dy * y;
    if (forward <= 0) continue;
    const sideways = dx * y - dy * x;
    const dist = forward * forward + 3 * sideways * sideways;
    if (dist < minDist) {
      minDist = dist;
      nearest = n;
    }
  }
  return nearest;
}

export function hasLinkBetween(links: GraphLink[], sourceId: string, targetId: string): boolean {
  return links.some((l) => {
    const currS = linkEndpointId(l.source);
    const currT = linkEndpointId(l.target);
    return (currS === sourceId && currT === targetId) || (currS === targetId && currT === sourceId);
  });
}

export function removeNodeAndLinks(
  nodes: GraphNode[],
  links: GraphLink[],
  nodeId: string,
): GardenData {
  return {
    nodes: nodes.filter((n) => n.id !== nodeId),
    links: links.filter(
      (l) => linkEndpointId(l.source) !== nodeId && linkEndpointId(l.target) !== nodeId,
    ),
  };
}

export function removeSingleLink(links: GraphLink[], link: GraphLink): GraphLink[] {
  const sId = linkEndpointId(link.source);
  const tId = linkEndpointId(link.target);
  return links.filter(
    (l) => !(linkEndpointId(l.source) === sId && linkEndpointId(l.target) === tId),
  );
}
