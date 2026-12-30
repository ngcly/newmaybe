import { inTrail, type GardenIndex, type Trail } from '../lib/graph-index';
import { yearsOf } from '../lib/period';
type View = 'trail' | 'map' | 'catalog';
export interface Position {
  view: View;
  focus?: string;
  trail?: string;
  from?: string;
  year?: string;
  hiddenFocus?: string;
  resume?: { view: 'catalog' | 'map'; year?: string; focus?: string };
  back?: { trail: string; focus: string };
}
export function trailPosition(t: Trail, focus = t.entry): Position {
  return { view: 'trail', trail: t.slug, focus };
}
export function locate(
  index: GardenIndex,
  params: URLSearchParams,
): { position: Position; message?: string } {
  const slug = params.get('trail'),
    id = params.get('focus'),
    view = params.get('view');
  const cutoff = params.get('year') || '';
  const year = yearsOf(index).includes(cutoff) ? cutoff : undefined;
  const t = index.trails.find((t) => t.slug === slug);
  if (id && index.works.has(id)) {
    if (t && inTrail(t, id)) return { position: trailPosition(t, id) };
    const visible = !year || index.works.get(id)!.date.slice(0, 4) <= year;
    return {
      position: {
        view: view === 'catalog' ? 'catalog' : 'map',
        focus: id,
        year: visible ? year : undefined,
      },
      message: visible ? '' : '作品晚于指定年份，已恢复全时段。',
    };
  }
  if (t) return { position: trailPosition(t), message: id ? '未找到该作品，已回到路线入口。' : '' };
  if (id || slug)
    return { position: { view: 'catalog' }, message: '此位置暂不可用，请从目录选择作品。' };
  if (view === 'map' || view === 'catalog') return { position: { view, year } };
  if (year) return { position: { view: 'map', year } };
  return { position: index.trails.length ? trailPosition(index.trails[0]) : { view: 'catalog' } };
}
export function publicPath(p: Position) {
  const params = new URLSearchParams();
  if (p.trail) params.set('trail', p.trail);
  else if (p.view === 'catalog' || !p.focus) params.set('view', p.view);
  if (p.year) params.set('year', p.year);
  if (p.focus) params.set('focus', p.focus);
  return '/?' + params.toString();
}
export function follow(index: GardenIndex, pos: Position, id: string): Position {
  const trail = index.trails.find((t) => t.slug === pos.trail);
  if (trail && inTrail(trail, id)) return trailPosition(trail, id);
  return {
    view: 'map',
    focus: id,
    year: pos.year,
    back:
      trail && pos.focus
        ? {
            trail: trail.slug,
            focus: pos.focus === trail.branch.id ? trail.branch.from : pos.focus,
          }
        : pos.back,
  };
}
