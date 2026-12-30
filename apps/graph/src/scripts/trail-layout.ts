import type { GardenIndex, Trail } from '../lib/graph-index';
import { action, button, element, label, show, text } from './graph-ui';
import { trailPosition, type Position } from './navigation';

type Spot = [number, number, string];
const layouts: Record<number, Spot[]> = {
  3: [
    [18, 38, 'below'],
    [51, 48, 'below'],
    [80, 71, 'below'],
    [73, 20, 'above'],
  ],
  4: [
    [16, 34, 'above'],
    [42, 49, 'below'],
    [60, 21, 'above'],
    [82, 59, 'below'],
    [21, 78, 'below'],
  ],
  5: [
    [16, 39, 'below'],
    [35, 20, 'above'],
    [53, 48, 'right'],
    [34, 78, 'below'],
    [77, 77, 'below'],
    [82, 24, 'above'],
  ],
};

export function setupWalk(index: GardenIndex, go: (p: Position) => void) {
  const pins = element('stations');
  const paths = document.querySelector<SVGSVGElement>('#paths')!;
  const map = element('walk-map');
  let current: Trail | undefined;
  const choices = index.trails.map((t) => {
    const choice = action(t.title, () => go(trailPosition(t)));
    choice.setAttribute('aria-label', t.title);
    return choice;
  });
  element('trails').replaceChildren(...choices);
  button('walk-list').onclick = () => {
    const list = map.classList.toggle('as-list');
    label('walk-list', list ? '简图' : '列表');
    button('walk-list').setAttribute('aria-pressed', String(list));
  };
  function place(t: Trail) {
    current = t;
    const coords = layouts[t.stops.length],
      years = t.stops.map((s) => Number(index.works.get(s.id)!.date.slice(0, 4)));
    const nodes = [...t.stops, t.branch];
    label(
      'range',
      Math.min(...years) + ' — ' + Math.max(...years) + '　·　' + t.stops.length + ' 站选读',
    );
    label('question', t.question);
    paths.replaceChildren();
    pins.replaceChildren();
    choices.forEach((c, i) => c.setAttribute('aria-pressed', String(t === index.trails[i])));
    nodes.forEach(({ id }, i) => {
      const [x, y, align] = coords[i],
        side = i === t.stops.length;
      const title = index.works.get(id)!.title;
      if (i > 0) {
        const from = side ? t.stops.findIndex((s) => s.id === t.branch.from) : i - 1;
        const [ax, ay] = coords[from];
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute(
          'd',
          'M' +
            ax +
            ' ' +
            ay +
            ' Q' +
            ((ax + x) / 2 + 1.8) +
            ' ' +
            ((ay + y) / 2 + (i % 2 ? 5 : -6)) +
            ' ' +
            x +
            ' ' +
            y,
        );
        if (side) path.setAttribute('stroke-dasharray', '4 5');
        path.dataset.from = nodes[from].id;
        path.dataset.to = id;
        paths.append(path);
      }
      const pin = action('', () => go(trailPosition(t, id)));
      pin.style.left = x + '%';
      pin.style.top = y + '%';
      pin.dataset.id = id;
      pin.setAttribute('aria-label', (side ? '岔路' : '第' + (i + 1) + '站') + ' · ' + title);
      pin.append(
        text('span', side ? '岔' : String(i + 1), 'number'),
        text('span', title, 'caption ' + align),
      );
      pin.onkeydown = (e) => {
        if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault();
          const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
          (pins.children[(i + delta + nodes.length) % nodes.length] as HTMLElement).focus();
        }
      };
      pins.append(pin);
    });
    button('first').onclick = () => go(trailPosition(t, t.stops[0].id));
  }
  return (t: Trail, id: string) => {
    if (current !== t) place(t);
    for (const pin of pins.querySelectorAll('button')) {
      if (pin.dataset.id === id) pin.setAttribute('aria-current', 'step');
      else pin.removeAttribute('aria-current');
    }
    paths
      .querySelectorAll('path')
      .forEach((p) => p.classList.toggle('hot', p.dataset.from === id || p.dataset.to === id));
    const i = t.stops.findIndex((s) => s.id === id),
      side = i < 0;
    const from = side ? t.stops.findIndex((s) => s.id === t.branch.from) : i;
    const prev = side ? from : from - 1,
      next = from + 1;
    const step = (key: string, n: number, prefix: string, suffix: string) => {
      const target = t.stops[n];
      show(key, !!target);
      if (!target) return;
      label(key, prefix + index.works.get(target.id)!.title + suffix);
      button(key).onclick = () => go(trailPosition(t, target.id));
    };
    step('prev', prev, side ? '← 回到第 ' + (prev + 1) + ' 站 · ' : '← ', '');
    step('next', next, side ? '继续主线 · ' : '', ' →');
    if (next === t.stops.length) {
      show('next', true);
      label('next', '回到开篇 ↺');
      button('next').onclick = () => go(trailPosition(t, t.stops[0].id));
    }
  };
}
