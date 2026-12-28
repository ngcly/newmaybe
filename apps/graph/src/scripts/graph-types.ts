import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3';

type GraphGroup = 'posts' | 'notes' | 'memories' | 'excerpts' | 'fragments' | string;

export interface GraphNode extends SimulationNodeDatum {
  id: string;
  title: string;
  group: GraphGroup;
  url?: string;
}

export interface GraphLink extends SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
}

export interface GardenData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export type GraphMode = 'view' | 'sandbox';

export function linkEndpointId(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.id;
}

export function linkEndpointTitle(endpoint: string | GraphNode): string {
  return typeof endpoint === 'string' ? endpoint : endpoint.title || endpoint.id;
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
  const others = visibleNodes.filter((n) => n.id !== current.id);
  if (others.length === 0) return null;

  const angleMap: Record<string, number> = {
    ArrowUp: -Math.PI / 2,
    ArrowDown: Math.PI / 2,
    ArrowLeft: Math.PI,
    ArrowRight: 0,
  };
  const angle = angleMap[key];
  const targetX = (current.x ?? 0) + Math.cos(angle) * 200;
  const targetY = (current.y ?? 0) + Math.sin(angle) * 200;

  let nearest = others[0];
  let minDist = Infinity;
  for (const n of others) {
    const dx = (n.x ?? 0) - targetX;
    const dy = (n.y ?? 0) - targetY;
    const dist = dx * dx + dy * dy;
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
