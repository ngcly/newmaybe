import {
  drag as d3Drag,
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  select,
  zoom as d3Zoom,
  zoomIdentity,
  type D3DragEvent,
  type D3ZoomEvent,
  type ForceLink,
  type ForceManyBody,
  type Simulation,
} from 'd3';
import { parseGardenData } from './graph-data';
import { resolveSubdomain as resolveSubdomainUrl } from '@newmaybe/content/utils';
import {
  cloneGardenData,
  linkEndpointCoord,
  linkEndpointId,
  hasLinkBetween,
  removeNodeAndLinks,
  removeSingleLink,
  type GardenData,
  type GraphLink,
  type GraphMode,
  type GraphNode,
} from './graph-types';
import {
  announceToScreenReader,
  getNodeColor,
  getNodeRadius,
  hideDetailCard,
  populateNodeList,
  renderHoverNodeCard,
  renderSelectedLinkCard,
  renderSelectedNodeCard,
  resetLinkEndpointLabels,
  setModeUI,
  typeLabels,
} from './graph-ui';
import { setupGraphControls, setupGraphKeyboard } from './graph-controls';

const svg = select<SVGSVGElement, unknown>('#graph');
const width = window.innerWidth;
const height = window.innerHeight;

// 配置信息（由服务端 Astro 模板根据 import.meta.env.DEV 注入，避免生产预览在 127.0.0.1 上被误判为开发模式）
const configEl = document.getElementById('subdomain-config');
const isDev = configEl?.getAttribute('data-dev') === 'true';
const resolveSubdomain = (url: string) => resolveSubdomainUrl(url, isDev);

let originalGardenData: GardenData = { nodes: [], links: [] };
let sandboxData: GardenData | null = null;
let nodes: GraphNode[] = [];
let links: GraphLink[] = [];
let currentMode: GraphMode = 'view';
let selectedNode: GraphNode | null = null;
let selectedLink: GraphLink | null = null;
let linkSourceNode: GraphNode | null = null;
let linkTargetNode: GraphNode | null = null;
let simulation: Simulation<GraphNode, GraphLink> | null = null;

const g = svg.append('g');
const linkGroup = g.append('g').attr('class', 'links-group');
const nodeGroup = g.append('g').attr('class', 'nodes-group');

const zoom = d3Zoom<SVGSVGElement, unknown>()
  .scaleExtent([0.1, 4])
  .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
    g.attr('transform', event.transform.toString());
  });
svg.call(zoom);

window.addEventListener('resize', () => {
  if (simulation) {
    simulation.force('center', forceCenter(window.innerWidth / 2, window.innerHeight / 2));
    simulation.alpha(0.3).restart();
  }
});

function resetLinkEndpoints() {
  linkSourceNode = null;
  linkTargetNode = null;
  resetLinkEndpointLabels();
}

function clearSelection() {
  selectedNode = null;
  selectedLink = null;
  nodeGroup.selectAll<SVGGElement, GraphNode>('.node').classed('active-selected', false);
  linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('active-selected-link', false);
  hideDetailCard();
  announceToScreenReader('已取消选择');
}

function selectNode(d: GraphNode) {
  selectedNode = d;
  selectedLink = null;
  nodeGroup
    .selectAll<SVGGElement, GraphNode>('.node')
    .classed('active-selected', (n) => n.id === d.id);
  linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('active-selected-link', false);
  renderSelectedNodeCard(d, currentMode);
  announceToScreenReader(`已选中：${d.title}，${typeLabels[d.group] || '想法'}`);
}

function selectLink(l: GraphLink) {
  selectedLink = l;
  selectedNode = null;
  nodeGroup.selectAll<SVGGElement, GraphNode>('.node').classed('active-selected', false);

  const sId = linkEndpointId(l.source);
  const tId = linkEndpointId(l.target);
  linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('active-selected-link', (d) => {
    return linkEndpointId(d.source) === sId && linkEndpointId(d.target) === tId;
  });

  const { sTitle, tTitle } = renderSelectedLinkCard(l);
  announceToScreenReader(`已选中连线：${sTitle} 到 ${tTitle}`);
}

function focusOnNode(d: GraphNode) {
  const scale = 1.3;
  const x = width / 2 - (d.x ?? 0) * scale;
  const y = height / 2 - (d.y ?? 0) * scale;
  svg.transition().duration(750).call(zoom.transform, zoomIdentity.translate(x, y).scale(scale));
  selectNode(d);
}

function handleMouseOver(event: MouseEvent, d: GraphNode) {
  const searchInput = document.getElementById('graph-search') as HTMLInputElement | null;
  if (currentMode !== 'view' && !searchInput?.value) return;

  const adjacentNodeIds = new Set<string>([d.id]);
  linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('highlighted', (l) => {
    const sId = linkEndpointId(l.source);
    const tId = linkEndpointId(l.target);
    if (sId === d.id || tId === d.id) {
      adjacentNodeIds.add(sId);
      adjacentNodeIds.add(tId);
      return true;
    }
    return false;
  });

  nodeGroup
    .selectAll<SVGGElement, GraphNode>('.node')
    .classed('dimmed', (n) => !adjacentNodeIds.has(n.id));
  const parent = (event.currentTarget as Element | null)?.parentElement;
  if (parent) select(parent).classed('active', true);

  if (selectedNode === null && selectedLink === null) {
    renderHoverNodeCard(d);
  }
}

function handleMouseOut(event: MouseEvent) {
  const searchInput = document.getElementById('graph-search') as HTMLInputElement | null;
  if (currentMode !== 'view' && !searchInput?.value) return;

  linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('highlighted', false);
  nodeGroup.selectAll<SVGGElement, GraphNode>('.node').classed('dimmed', false);
  const parent = (event.currentTarget as Element | null)?.parentElement;
  if (parent) select(parent).classed('active', false);

  if (selectedNode === null && selectedLink === null) {
    hideDetailCard();
  }
}

function dragstarted(event: D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
  if (!event.active) simulation?.alphaTarget(0.3).restart();
  d.fx = d.x;
  d.fy = d.y;
}

function dragged(event: D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
  d.fx = event.x;
  d.fy = event.y;
}

function dragended(event: D3DragEvent<SVGGElement, GraphNode, GraphNode>, d: GraphNode) {
  if (!event.active) simulation?.alphaTarget(0);
  d.fx = null;
  d.fy = null;
}

function updateGraph() {
  if (
    (linkSourceNode && !nodes.includes(linkSourceNode)) ||
    (linkTargetNode && !nodes.includes(linkTargetNode))
  ) {
    resetLinkEndpoints();
  }

  const linkSel = linkGroup
    .selectAll<SVGLineElement, GraphLink>('line')
    .data(links, (d) => `${linkEndpointId(d.source)}-${linkEndpointId(d.target)}`);
  linkSel.exit().remove();

  const linkEnter = linkSel
    .enter()
    .append('line')
    .attr('class', 'link')
    .attr('role', 'presentation')
    .on('click', (event: MouseEvent, d: GraphLink) => {
      if (currentMode === 'sandbox') {
        event.stopPropagation();
        selectLink(d);
      }
    });
  const link = linkEnter.merge(linkSel);

  const nodeSel = nodeGroup.selectAll<SVGGElement, GraphNode>('.node').data(nodes, (d) => d.id);
  nodeSel.exit().remove();

  const nodeEnter = nodeSel
    .enter()
    .append('g')
    .attr('class', 'node')
    .call(
      d3Drag<SVGGElement, GraphNode>()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended),
    );

  nodeEnter
    .append('circle')
    .attr('r', (d) => getNodeRadius(d.group))
    .attr('fill', (d) => getNodeColor(d.group))
    .attr('role', 'button')
    .attr('tabindex', 0)
    .attr('aria-label', (d) => `${d.title} (${typeLabels[d.group] || '想法'})`)
    .on('mouseover', handleMouseOver)
    .on('mouseout', handleMouseOut)
    .on('click', (event: MouseEvent, d: GraphNode) => {
      event.stopPropagation();
      selectNode(d);
    })
    .on('dblclick', (_event: MouseEvent, d: GraphNode) => {
      if (d.url) window.open(resolveSubdomain(d.url), '_blank');
    });

  nodeEnter
    .append('text')
    .attr('dx', (d) => getNodeRadius(d.group) + 6)
    .attr('dy', 4)
    .text((d) => d.title);

  const node = nodeEnter.merge(nodeSel);
  // select propagates the new parent datum to reused children after a keyed import.
  node
    .select<SVGCircleElement>('circle')
    .attr('r', (d) => getNodeRadius(d.group))
    .attr('fill', (d) => getNodeColor(d.group))
    .attr('aria-label', (d) => `${d.title} (${typeLabels[d.group] || '想法'})`);
  node
    .select<SVGTextElement>('text')
    .attr('dx', (d) => getNodeRadius(d.group) + 6)
    .text((d) => d.title);

  svg.on('click', () => clearSelection());

  if (simulation) {
    simulation.nodes(nodes);
    simulation.force<ForceLink<GraphNode, GraphLink>>('link')?.links(links);
    simulation.on('tick', () => {
      link
        .attr('x1', (d) => linkEndpointCoord(d.source, 'x'))
        .attr('y1', (d) => linkEndpointCoord(d.source, 'y'))
        .attr('x2', (d) => linkEndpointCoord(d.target, 'x'))
        .attr('y2', (d) => linkEndpointCoord(d.target, 'y'));
      node.attr('transform', (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);
    });
    simulation.alpha(0.3).restart();
  }

  populateNodeList(nodes, focusOnNode);
}

setupGraphKeyboard(svg, () => ({
  selectedNode,
  selectedLink,
  getVisibleNodes: () =>
    nodeGroup
      .selectAll<SVGGElement, GraphNode>('.node')
      .filter(function () {
        return !this.classList.contains('dimmed');
      })
      .data(),
  clearSelection,
  focusOnNode,
}));

function switchToSandbox() {
  if (currentMode === 'sandbox') return;
  const next = sandboxData ? sandboxData : cloneGardenData(originalGardenData);
  nodes = next.nodes;
  links = next.links;
  clearSelection();
  currentMode = 'sandbox';
  setModeUI('sandbox', Boolean(selectedNode));
  updateGraph();
}

function switchToView() {
  if (currentMode === 'view') return;
  sandboxData = { nodes, links };
  currentMode = 'view';
  setModeUI('view', false);
  const copy = cloneGardenData(originalGardenData);
  nodes = copy.nodes;
  links = copy.links;
  clearSelection();
  updateGraph();
}

const centerPosition = () => ({ x: width / 2, y: height / 2, vx: 0, vy: 0 });
function checkUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const focus = nodes.find((node) => node.id === params.get('focus'));
  if (focus) return setTimeout(() => focusOnNode(focus), 150);
  const addNodeParam =
    new URLSearchParams(location.hash.slice(1)).get('draft') || params.get('add_node');
  if (!addNodeParam) return;

  currentMode = 'sandbox';
  setModeUI('sandbox', Boolean(selectedNode));
  const id = `sandbox-notes-${Date.now()}`;
  const created: GraphNode = {
    id,
    title: addNodeParam,
    group: 'notes',
    ...centerPosition(),
  };
  nodes.push(created);
  window.history.replaceState({}, document.title, window.location.pathname);
  setTimeout(() => focusOnNode(created), 150);
}

fetch('/graph-data.json')
  .then((res) => {
    if (!res.ok) throw new Error(`Failed to fetch graph data (${res.status})`);
    return res.json() as Promise<unknown>;
  })
  .then((raw: unknown) => {
    const data = parseGardenData(raw);
    originalGardenData = cloneGardenData(data);
    const initial = cloneGardenData(data);
    nodes = initial.nodes;
    links = initial.links;

    simulation = forceSimulation<GraphNode, GraphLink>(nodes)
      .force(
        'link',
        forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance(120),
      )
      .force('charge', forceManyBody<GraphNode>().strength(-240))
      .force('center', forceCenter(width / 2, height / 2))
      .force(
        'collision',
        forceCollide<GraphNode>().radius((d) => getNodeRadius(d.group) + 25),
      );

    populateNodeList(nodes, focusOnNode);
    checkUrlParams();
    updateGraph();
    setupGraphControls({
      getNodes: () => nodes,
      getLinks: () => links,
      getSelectedNode: () => selectedNode,
      getSelectedLink: () => selectedLink,
      resolveSubdomain,
      switchToView,
      switchToSandbox,
      addSandboxNode: (title, group) => {
        const created: GraphNode = {
          id: `sandbox-${group}-${Date.now()}`,
          title,
          group,
          x: width / 2 + (Math.random() - 0.5) * 50,
          y: height / 2 + (Math.random() - 0.5) * 50,
          vx: 0,
          vy: 0,
        };
        nodes.push(created);
        updateGraph();
        return created;
      },
      setLinkSource: () => {
        if (!selectedNode) return alert('请在图谱中选中一个节点作为连线起点');
        linkSourceNode = selectedNode;
        const lbl = document.getElementById('link-source-label');
        if (lbl) lbl.innerText = `起点: ${selectedNode.title}`;
      },
      setLinkTarget: () => {
        if (!selectedNode) return alert('请在图谱中选中一个节点作为连线终点');
        linkTargetNode = selectedNode;
        const lbl = document.getElementById('link-target-label');
        if (lbl) lbl.innerText = `终点: ${selectedNode.title}`;
      },
      createLink: () => {
        if (
          (linkSourceNode && !nodes.includes(linkSourceNode)) ||
          (linkTargetNode && !nodes.includes(linkTargetNode))
        ) {
          resetLinkEndpoints();
        }
        if (!linkSourceNode || !linkTargetNode) return alert('需要同时设置连线的起点和终点端点');
        if (linkSourceNode.id === linkTargetNode.id) return alert('同一个节点不能自我循环连接');
        const sId = linkSourceNode.id;
        const tId = linkTargetNode.id;
        if (hasLinkBetween(links, sId, tId)) return alert('这两个想法之间已存在连线');
        links.push({ source: sId, target: tId });
        resetLinkEndpoints();
        updateGraph();
      },
      deleteSelectedNode: () => {
        if (!selectedNode) return;
        if (!confirm(`确定要在思维沙盒中删除节点「${selectedNode.title}」及其关联的全部线段吗？`)) {
          return;
        }
        const next = removeNodeAndLinks(nodes, links, selectedNode.id);
        nodes = next.nodes;
        links = next.links;
        clearSelection();
        updateGraph();
      },
      deleteSelectedLink: () => {
        if (!selectedLink) return;
        if (!confirm('确定要断开此关联吗？')) return;
        links = removeSingleLink(links, selectedLink);
        clearSelection();
        updateGraph();
      },
      loadOriginalGarden: () => {
        if (!confirm('这会清空沙盒当前的修改，并重新导入思维花园的默认模版，是否继续？')) return;
        const copy = cloneGardenData(originalGardenData);
        nodes = copy.nodes;
        links = copy.links;
        clearSelection();
        updateGraph();
      },
      clearAll: () => {
        if (!confirm('确定要清除画布上全部的想法和连线，从空白网格开始构建吗？')) return;
        nodes = [];
        links = [];
        clearSelection();
        updateGraph();
      },
      importGarden: (imported) => {
        nodes = imported.nodes.map((node) => ({
          ...node,
          x: width / 2 + (Math.random() - 0.5) * 120,
          y: height / 2 + (Math.random() - 0.5) * 120,
        }));
        links = imported.links;
        clearSelection();
        updateGraph();
      },
      applySearchFilter: (query) => {
        if (query) {
          nodeGroup
            .selectAll<SVGGElement, GraphNode>('.node')
            .classed('dimmed', (n) => !n.title.toLowerCase().includes(query));
          linkGroup.selectAll<SVGLineElement, GraphLink>('line').classed('highlighted', false);
        } else {
          nodeGroup.selectAll<SVGGElement, GraphNode>('.node').classed('dimmed', false);
        }
      },
      focusOnNode,
      setLinkDistance: (val) => {
        simulation?.force<ForceLink<GraphNode, GraphLink>>('link')?.distance(val);
        simulation?.alpha(0.1).restart();
      },
      setChargeStrength: (val) => {
        simulation?.force<ForceManyBody<GraphNode>>('charge')?.strength(-val);
        simulation?.alpha(0.1).restart();
      },
      setCollisionPadding: (val) => {
        simulation?.force(
          'collision',
          forceCollide<GraphNode>().radius((d) => getNodeRadius(d.group) + val - 25),
        );
        simulation?.alpha(0.1).restart();
      },
      refreshThemeColors: () => {
        nodeGroup
          .selectAll<SVGCircleElement, GraphNode>('circle')
          .attr('fill', (d) => getNodeColor(d.group));
      },
    });
  });
