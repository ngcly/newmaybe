import { readingMap, through, yearsOf } from '../lib/period';
import type { GardenIndex } from '../lib/graph-index';
import { button, element, label, show } from './graph-ui';
import type { Position } from './navigation';
export function setupPeriod(
  full: GardenIndex,
  change: (year?: string, focus?: string) => void,
  compare: (a: string, b: string) => void,
) {
  const select = element<HTMLSelectElement>('through-year');
  const years = yearsOf(full);
  const gaps: string[] = [];
  for (const [i, y] of years.entries()) {
    select.add(new Option('截至 ' + y + ' 年', y));
    const a = Number(years[i - 1]) + 1,
      b = Number(y) - 1;
    if (a <= b) gaps.push(a === b ? String(a) : a + '–' + b);
  }
  if (gaps.length) label('year-gaps', gaps.join('、') + ' 年暂无公开记录。');
  const snapshots = new Map<string, GardenIndex>([['', full]]);
  const maps = new WeakMap<GardenIndex, ReturnType<typeof readingMap>>();
  let held: string | undefined;
  let current: Position;
  function setHeld(id?: string) {
    held = id;
    show('held', !!held);
    if (held) label('held-title', '已选《' + full.works.get(held)!.title + '》，再选一篇对读。');
    const chosen = held === current.focus;
    label(
      'choose-pair',
      held ? (chosen ? '取消选篇' : '与《' + full.works.get(held)!.title + '》对读') : '选作对读',
    );
    button('choose-pair').setAttribute('aria-pressed', String(!!held && chosen));
  }
  button('release').onclick = () => setHeld();
  button('choose-pair').onclick = () => {
    if (!current.focus) return;
    if (held && current.focus !== held) compare(held, current.focus);
    else setHeld(held ? undefined : current.focus);
  };
  select.onchange = () => change(select.value || undefined);
  button('all-years').onclick = () => change();
  button('earlier').onclick = () =>
    change(years[(current.year ? years.indexOf(current.year) : years.length) - 1]);
  button('later').onclick = () => change(years[years.indexOf(current.year!) + 1]);
  return {
    update(pos: Position) {
      current = pos;
      const y = pos.year || '';
      if (!snapshots.has(y)) snapshots.set(y, through(full, y));
      const subset = snapshots.get(y)!;
      if (!maps.has(subset)) maps.set(subset, readingMap(subset));
      const trail = pos.view === 'trail';
      show('period', !trail);
      show('choose-pair', !trail);
      show('resume-view', trail && !!pos.resume);
      if (pos.resume)
        label(
          'resume-period',
          '← 回到' +
            (pos.resume.year ? ' ' + pos.resume.year + ' 年' : '') +
            (pos.resume.view === 'map' ? '全图' : '目录'),
        );
      select.value = y;
      button('earlier').disabled = !years.length || y === years[0];
      button('later').disabled = !y;
      show('all-years', !!y);
      label(
        'period-count',
        subset.nodes.length +
          ' 篇 · ' +
          subset.pairs.size +
          ' 对关系 · ' +
          subset.singles.length +
          ' 篇独立',
      );
      const future = pos.hiddenFocus && full.works.get(pos.hiddenFocus);
      show('future-work', !!future);
      if (future) {
        label(
          'future-caption',
          '《' + future.title + '》在 ' + future.date.slice(0, 4) + ' 年出现。',
        );
        button('find-future').onclick = () => change(undefined, future.id);
      }
      setHeld(held && subset.works.has(held) ? held : undefined);
      return { subset, map: maps.get(subset)! };
    },
  };
}
