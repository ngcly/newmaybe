import {
  select,
  drag,
  forceSimulation,
  forceX,
  forceY,
  forceManyBody,
  forceLink,
  forceCollide,
  zoom,
  zoomIdentity,
  type Simulation,
  type ZoomTransform,
} from 'd3';
import {
  findNearestNodeInDirection,
  linkEndpointCoord,
  linkEndpointId,
  cloneGardenData,
  type GardenData,
  type GraphLink,
  type GraphNode,
} from './graph-types';
import {
  element,
  button,
  getNodeColor,
  getNodeRadius,
  label,
  shortTitle,
  typeLabels,
  text,
} from './graph-ui';
import { layoutLabels } from './network-labels';
import { setupGraphExport } from './graph-export';

interface Events {
  pick: (id?: string) => void;
  compare: (source: string, target: string) => void;
}
export function setupNetwork(events: Events) {
  const svg = select<SVGSVGElement, unknown>('#graph'),
    stage = svg.node()!;
  const g = svg.append('g');
  let sim: Simulation<GraphNode, GraphLink> | undefined;
  let source: GardenData | undefined;
  let nodes: GraphNode[] = [],
    links: GraphLink[] = [];
  let selected = '',
    hover = '',
    query: Set<string> | null = null;
  let edge: [string, string] | undefined;
  let camera = zoomIdentity;
  let width = 0,
    height = 0;
  let gestures = false;
  const remembered = new WeakMap<
    GardenData,
    { camera: ZoomTransform; nodes: GraphNode[]; width: number; height: number }
  >();
  const zoomer = zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.035, 5])
    .filter((e) => (!e.type.startsWith('touch') || gestures) && e.type !== 'dblclick' && !e.button)
    .on('zoom', (e) => {
      camera = e.transform;
      g.attr('transform', camera.toString());
      labels();
    });
  svg.call(zoomer).on('click', () => events.pick());
  const dots = () => g.selectAll<SVGGElement, GraphNode>('g.node');
  const lines = () => g.selectAll<SVGLineElement, GraphLink>('line.link');
  const radius = (n: GraphNode) => getNodeRadius(n.group);
  const titles = new Map<string, string>();
  function labels() {
    layoutLabels(dots().nodes(), camera, width, height);
  }
  function highlight() {
    const focus = selected || hover;
    const near = new Set([focus]);
    lines()
      .classed('highlighted', (l) => {
        const a = linkEndpointId(l.source),
          b = linkEndpointId(l.target);
        if ((a === focus || b === focus) && (!query || (query.has(a) && query.has(b)))) {
          near.add(a);
          near.add(b);
          return true;
        }
        return false;
      })
      .classed(
        'active-selected-link',
        (l) =>
          !!edge && edge[0] === linkEndpointId(l.source) && edge[1] === linkEndpointId(l.target),
      );
    dots()
      .classed('active-selected', (n) => n.id === selected)
      .classed('active', (n) => n.id === hover)
      .classed('near', (n) => near.has(n.id))
      .classed('dimmed', (n) =>
        query ? !query.has(n.id) : !!focus && n.id !== hover && !near.has(n.id),
      );
    label('hover-title', titles.get(hover) || '');
    labels();
  }
  function draw() {
    g.selectAll<SVGLineElement, GraphLink>('line')
      .attr('x1', (l) => linkEndpointCoord(l.source, 'x'))
      .attr('y1', (l) => linkEndpointCoord(l.source, 'y'))
      .attr('x2', (l) => linkEndpointCoord(l.target, 'x'))
      .attr('y2', (l) => linkEndpointCoord(l.target, 'y'));
    dots().attr('transform', (n) => 'translate(' + n.x + ',' + n.y + ')');
  }
  function apply(x: number, y: number, k: number) {
    svg.call(
      zoomer.transform,
      zoomIdentity.translate(width / 2 - x * k, height / 2 - y * k).scale(k),
    );
  }
  function fit() {
    if (!nodes.length) {
      apply(0, 0, 1);
      return;
    }
    const xs = nodes.map((n) => n.x!),
      ys = nodes.map((n) => n.y!);
    const l = Math.min(...xs),
      r = Math.max(...xs),
      t = Math.min(...ys),
      b = Math.max(...ys);
    apply(
      (l + r) / 2 + (nodes[0]?.day && l === r ? Math.min(width * 0.22, 92) : 0),
      (b + t) / 2,
      Math.min(1.35, (width - 66) / (r - l + 30), (height - 60) / (b - t + 30)),
    );
  }
  function focus(id: string, center = true) {
    selected = id;
    edge = undefined;
    const node = nodes.find((n) => n.id === id);
    if (node) {
      const x = camera.applyX(node.x!),
        y = camera.applyY(node.y!);
      if (center) apply(node.x!, node.y!, 1.12);
      else if (x < 0 || x > width || y < 0 || y > height) fit();
    }
    highlight();
  }
  function resize() {
    if (!source || !stage.clientWidth || !stage.clientHeight) return;
    const dx = stage.clientWidth - width,
      dy = stage.clientHeight - height;
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (dx || dy) {
      if (selected) focus(selected);
      else fit();
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  function stop() {
    sim?.stop();
    sim = undefined;
    element('physics-panel').oninput = null;
    label('hover-title', '');
    if (source) remembered.set(source, { camera, nodes, width, height });
    source = undefined;
    hover = selected = '';
    query = null;
    edge = undefined;
    nodes = [];
    links = [];
    g.selectAll('*').remove();
    titles.clear();
  }
  function setData(data: GardenData, sandbox: boolean) {
    if (source === data) {
      resize();
      return;
    }
    stop();
    source = data;
    width = stage.clientWidth;
    height = stage.clientHeight;
    const copy = cloneGardenData(data);
    const old = remembered.get(data);
    nodes = old?.nodes || copy.nodes;
    links = copy.links;
    const linked = new Set(
      links.flatMap((l) => [linkEndpointId(l.source), linkEndpointId(l.target)]),
    );
    const singles = sandbox ? [] : nodes.filter((n) => !linked.has(n.id));
    const free = nodes.filter((n) => sandbox || linked.has(n.id));
    const length = +element<HTMLInputElement>('slider-link-dist').value;
    const link = forceLink<GraphNode, GraphLink>(links)
      .id((n) => n.id)
      .distance(length);
    const charge = forceManyBody<GraphNode>().strength(
      -Number(element<HTMLInputElement>('slider-charge').value),
    );
    const distance = () =>
      forceCollide<GraphNode>().radius(
        (n) => radius(n) + Number(element<HTMLInputElement>('slider-collision').value),
      );
    sim = forceSimulation<GraphNode, GraphLink>(free)
      .force('link', link)
      .force('charge', charge)
      .force('x', forceX(0).strength(0.055))
      .force('y', forceY(0).strength(0.085))
      .force('collision', distance())
      .stop();
    function arrange() {
      if (sandbox) return;
      // Spread the connected group across the landscape viewport.
      for (const n of free) n.x = n.x! * 1.65;
      const base = Math.max(0, ...free.map((n) => n.y!)) + 100;
      const cols =
        !free.length && singles.length <= 7
          ? 1
          : Math.min(singles.length, Math.ceil(Math.sqrt(singles.length)));
      singles.forEach((n, i) => {
        n.x = ((i % cols) - (cols - 1) / 2) * 219;
        n.y = base + Math.floor(i / cols) * 55;
      });
    }
    function settle() {
      sim
        ?.stop()
        .alpha(1)
        .tick(nodes.length > 500 ? 32 : 155);
      arrange();
      draw();
      fit();
      highlight();
    }
    element('physics-panel').oninput = () => {
      link.distance(+element<HTMLInputElement>('slider-link-dist').value);
      charge.strength(-Number(element<HTMLInputElement>('slider-charge').value));
      sim?.force('collision', distance());
      for (const input of document.querySelectorAll<HTMLInputElement>('.sliders input'))
        label(input.id.replace('slider', 'val'), input.value);
      settle();
    };
    const edges = g
      .selectAll('g.edge')
      .data(links)
      .join('g')
      .attr('class', 'edge')
      .on('click', (e, l) => {
        e.stopPropagation();
        events.compare(linkEndpointId(l.source), linkEndpointId(l.target));
      });
    edges.append('line').attr('class', 'edge-target');
    edges.append('line').attr('class', 'link');
    const items = g
      .selectAll<SVGGElement, GraphNode>('g.node')
      .data(nodes)
      .join('g')
      .attr('class', 'node')
      .on('mouseenter', (_, n) => {
        hover = n.id;
        highlight();
      })
      .on('mouseleave', () => {
        hover = '';
        highlight();
      })
      .on('click', (e, n) => {
        e.stopPropagation();
        events.pick(n.id);
      })
      .on('dblclick', (e, n) => {
        e.stopPropagation();
        if (n.url) window.open(n.url, '_blank', 'noopener,noreferrer');
      })
      .call(
        drag<SVGGElement, GraphNode>()
          .filter((e) => !e.button && (!e.type.startsWith('touch') || gestures))
          .on('start', (_, n) => {
            n.fx = n.x;
            n.fy = n.y;
          })
          .on('drag', (e, n) => {
            n.x = n.fx = e.x;
            n.y = n.fy = e.y;
            draw();
          })
          .on('end', (_, n) => {
            n.fx = n.fy = null;
            labels();
          }),
      );
    items.append('path').attr('class', 'node-target').attr('d', 'M0 0h0');
    items
      .append('circle')
      .attr('r', radius)
      .attr('fill', (n) => getNodeColor(n.group))
      .attr('role', 'button')
      .attr('tabindex', 0)
      .on('focus', (_, n) => {
        const x = camera.applyX(n.x!),
          y = camera.applyY(n.y!);
        if (x < 0 || x > width || y < 0 || y > height) apply(n.x!, n.y!, camera.k);
      })
      .attr(
        'aria-label',
        (n) =>
          (sandbox ? shortTitle(n.title) : n.title) +
          ' · ' +
          (Object.hasOwn(typeLabels, n.group) ? typeLabels[n.group] : '想法'),
      )
      .on('keydown', (e: KeyboardEvent, n) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          events.pick(n.id);
          return;
        }
        if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const next = findNearestNodeInDirection(
            n,
            nodes.filter((m) => !query || query.has(m.id)),
            e.key,
          );
          if (next) {
            events.pick(next.id);
            focus(next.id);
            dots()
              .filter((m) => m.id === next.id)
              .select<SVGCircleElement>('circle')
              .node()
              ?.focus({ preventScroll: true });
          }
        }
      });
    items
      .append('text')
      .attr('y', 4)
      .text((n) => {
        const title = (n.day ? n.day + '  ·  ' : '') + shortTitle(n.title);
        titles.set(n.id, title);
        return title;
      });
    label(
      'network-count',
      nodes.length + ' 个节点 · ' + links.length + (sandbox ? ' 条连线' : ' 对关系'),
    );
    if (old) {
      draw();
      svg.call(zoomer.transform, old.camera);
      if (width !== old.width || height !== old.height) fit();
      highlight();
    } else settle();
  }
  button('layout-reset').onclick = () => {
    for (const input of document.querySelectorAll<HTMLInputElement>('.sliders input'))
      input.value = input.defaultValue;
    element('physics-panel').dispatchEvent(new Event('input'));
  };
  button('overview').onclick = () => {
    events.pick();
    fit();
  };
  button('raise').onclick = () => svg.call(zoomer.scaleBy, 1.4);
  button('lower').onclick = () => svg.call(zoomer.scaleBy, 1 / 1.4);
  button('touch-switch').onclick = () => {
    gestures = !gestures;
    stage.classList.toggle('touch', gestures);
    button('touch-switch').setAttribute('aria-pressed', String(gestures));
    label('touch-switch', gestures ? '退出手势' : '启用手势');
  };
  for (const [group, name] of Object.entries(typeLabels)) {
    const key = text('span', name);
    key.dataset.group = group;
    element('legend').append(key);
  }
  setupGraphExport();
  return {
    setData,
    focus,
    stop,
    selectLink(a: string, b: string) {
      selected = '';
      edge = [a, b];
      highlight();
    },
    filter(ids: Set<string> | null) {
      query = ids;
      highlight();
    },
    refresh() {
      dots()
        .select('circle')
        .attr('fill', (n) => getNodeColor(n.group));
    },
    destroy() {
      stop();
      observer.disconnect();
      svg.on('.zoom', null);
    },
  };
}
export type Network = ReturnType<typeof setupNetwork>;
