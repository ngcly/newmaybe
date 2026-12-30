import { select, type ZoomTransform } from 'd3';
import type { GraphNode } from './graph-types';
import { getNodeRadius } from './graph-ui';

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const sizes = new WeakMap<SVGTextElement, number>();
function priority(el: SVGGElement) {
  if (el.classList.contains('active-selected')) return 3;
  if (el.classList.contains('active')) return 2;
  return el.classList.contains('near') ? 1 : 0;
}

// Place screen-sized labels around the visible dots, even while zoomed out.
// Each row only tests nearby obstacles, including the dots awaiting labels.
export function layoutLabels(
  elements: SVGGElement[],
  camera: ZoomTransform,
  width: number,
  height: number,
) {
  const rows = new Map<number, Rect[]>();
  function visit(box: Rect, check: (row: Rect[]) => boolean) {
    for (let i = Math.floor(box.top / 24); i <= Math.floor(box.bottom / 24); i++) {
      let row = rows.get(i);
      if (!row) rows.set(i, (row = []));
      if (check(row)) return true;
    }
    return false;
  }
  const reserve = (box: Rect) =>
    visit(box, (row) => {
      row.push(box);
      return false;
    });
  const clear = (box: Rect) =>
    !visit(box, (row) =>
      row.some(
        (o) => o.left < box.right && o.right > box.left && o.top < box.bottom && o.bottom > box.top,
      ),
    );
  const items = elements.map((el) => {
    const n = select<SVGGElement, GraphNode>(el).datum();
    const x = camera.applyX(n.x!),
      y = camera.applyY(n.y!),
      r = getNodeRadius(n.group) * camera.k + 3;
    const tag = el.querySelector('text')!;
    const w =
      sizes.get(tag) ??
      Math.ceil(
        Math.max(tag.getComputedTextLength(), n.day ? 0 : (tag.textContent?.length || 0) * 13),
      ) + 6;
    sizes.set(tag, w);
    reserve({ left: x - r, right: x + r, top: y - r, bottom: y + r });
    return { el, tag, x, y, r, w, rank: priority(el) };
  });
  items.sort((a, b) => b.rank - a.rank);
  for (const { el, tag, x, y, r, w, rank } of items) {
    const center = Math.max(4, Math.min(width - w - 4, x - w / 2));
    const choices = [
      [x + r + 3, y],
      [x - r - w - 3, y],
      [center, y - r - 11],
      [center, y + r + 11],
    ]
      .map(([left, mid]) => ({ left, right: left + w, top: mid - 10, bottom: mid + 10 }))
      .filter((b) => b.left >= 2 && b.right <= width - 2 && b.top >= 1 && b.bottom < height);
    const box = choices.find(clear) || (rank === 3 ? choices[0] : undefined);
    if (!box || el.classList.contains('dimmed') || x < 0 || x > width || y < 0 || y > height) {
      tag.setAttribute('visibility', 'hidden');
      continue;
    }
    reserve(box);
    tag.setAttribute('visibility', 'visible');
    tag.setAttribute('transform', 'scale(' + 1 / camera.k + ')');
    tag.setAttribute('x', String(box.left - x + 2));
    tag.setAttribute('y', String(box.top - y + 14));
  }
}
