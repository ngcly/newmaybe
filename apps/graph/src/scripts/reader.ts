import { pairKey, inTrail, type Work, type GardenIndex, type Trail } from '../lib/graph-index';
import { follow, publicPath, trailPosition, type Position } from './navigation';
import { element, action, button, text, label, show, link, announce } from './graph-ui';
import { relatedSites } from './related-sites';
import { setupActions } from './graph-controls';

function describeWork(n: Work) {
  return [
    n.date + (n.group === 'excerpts' ? ' 收录' : ''),
    n.author,
    n.source,
    n.location,
    n.mood,
    n.stage,
    n.excerpted && '节选',
    n.minutes && '全文约 ' + n.minutes + ' 分钟',
    n.version && 'v' + n.version,
    n.updated && '更新于 ' + n.updated,
    ...n.tags,
  ]
    .filter(Boolean)
    .join(' · ');
}
const pad = (n: number) => String(n).padStart(2, '0');
export function setupReader(
  index: GardenIndex,
  getPosition: () => Position,
  go: (p: Position) => void,
) {
  const work = (id: string) => index.works.get(id)!;
  const dialog = element<HTMLDialogElement>('parallel');
  const compare = button('compare');
  button('close-pair').onclick = () => dialog.close();
  dialog.onclose = () => compare.setAttribute('aria-expanded', 'false');
  const jump = (id: string) => go(follow(index, getPosition(), id));
  function pair(a: string, b: string) {
    const relation = index.relations.get(pairKey(a, b));
    const block = element('pair-content');
    const outgoing = index.outgoing.get(a)!.has(b);
    const linked = index.neighbors.get(a)!.has(b);
    const both = outgoing && index.incoming.get(a)!.has(b);
    const columns = text('div', '', 'pair-columns');
    for (const id of [a, b]) {
      const n = work(id),
        side = text('article', '');
      const quote = relation ? relation.anchors[relation.a === id ? 0 : 1] : n.preview;
      side.append(
        text('p', [n.date, n.kind, n.author, n.source].filter(Boolean).join(' · '), 'eyebrow'),
        text('h3', n.title),
        text('blockquote', quote),
        link('读原文 ↗', n.url),
        action('在图中看', () => {
          dialog.close();
          jump(id);
        }),
      );
      columns.append(side);
    }
    const mark = both ? ' ↔ ' : outgoing ? ' → ' : ' ← ';
    label('comparison-heading', '对读 · ' + (relation?.kind || (linked ? '相关' : '自选两篇')));
    block.replaceChildren(columns);
    if (relation) block.append(text('p', relation.note, 'pair-note'));
    block.append(
      text(
        'p',
        linked
          ? '原文关联　' + work(a).title + mark + work(b).title
          : '本次为自选对读，两篇原文没有直接关联。',
        'meta',
      ),
    );
    compare.setAttribute('aria-expanded', 'true');
    dialog.showModal();
  }
  function related(id: string, t?: Trail) {
    const list = element('connections-list');
    list.replaceChildren();
    const group = element<HTMLDetailsElement>('connections');
    const adjacent = [...index.neighbors.get(id)!];
    group.open = !t;
    group.querySelector('summary')!.textContent = adjacent.length
      ? '与它相关 · ' + adjacent.length
      : '独立篇目 · 继续翻阅';
    for (const dest of adjacent) {
      const n = work(dest);
      const r = index.relations.get(pairKey(id, dest));
      const line = text('div', '', 'related-line');
      line.append(
        text('span', r?.kind || '相关', 'meta'),
        action(n.title, () => jump(dest)),
        action('对读', () => pair(id, dest)),
      );
      list.append(line);
    }
    if (!adjacent.length) {
      const n = work(id),
        same = index.nodes.filter((m) => m.id !== id && m.date === n.date);
      const entries = index.nodes
        .filter((m) => m.group === n.group)
        .sort((a, b) => a.date.localeCompare(b.date));
      const at = entries.indexOf(n);
      const near = same.length ? same : [entries[at - 1], entries[at + 1]].filter(Boolean);
      list.append(text('p', same.length ? '同日收录' : '同类篇目', 'meta'));
      for (const m of near) list.append(action(m.title + ' →', () => jump(m.id)));
      if (!near.length) list.append(action('浏览全部目录', () => go({ view: 'catalog' })));
    }
  }
  function explore() {
    const box = element('explore');
    box.replaceChildren(
      text('p', '思考的经纬', 'eyebrow'),
      text(
        'h2',
        index.doubles.length ? '从两篇读起' : index.pairs.size ? '从图中选一篇' : '按日期读作品',
      ),
    );
    for (const p of index.doubles) {
      box.append(
        action(
          work(p.source).title + ' · ' + work(p.target).title,
          () => pair(p.source, p.target),
          'duet',
        ),
      );
    }
    box.append(text('h3', '独立篇目 · ' + index.singles.length));
    for (const n of index.singles
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, index.pairs.size ? 4 : 12))
      box.append(action(n.title, () => jump(n.id), 'single'));
    box.append(action('查看全部目录 →', () => go({ view: 'catalog' }), 'see-all'));
  }
  return {
    pair,
    render: (pos: Position, t: Trail | undefined, visible: GardenIndex) => {
      index = visible;
      const n = pos.focus ? work(pos.focus) : undefined;
      relatedSites(n);
      show('reader', !!n);
      show('explore', !n);
      show('connections', !!n);
      if (!n) {
        explore();
        return;
      }
      const i = t?.stops.findIndex((s) => s.id === n.id) ?? -1;
      const num = t ? (i < 0 ? '岔路' : pad(i + 1) + ' / ' + pad(t.stops.length)) + '　·　' : '';
      label('read-meta', num + n.kind);
      label('read-title', n.title);
      label('read-date', describeWork(n));
      label('passage', n.preview);
      label('comment', n.comment ? '评注　' + n.comment : '');
      show('comment', !!n.comment);
      setupActions(n, publicPath(pos));
      const more = element('related'),
        ending = element('ending');
      more.replaceChildren();
      ending.replaceChildren();
      const other =
        pos.from ||
        (t
          ? i < 0
            ? t.branch.from
            : t.stops[i === 0 ? 1 : i - 1].id
          : [...index.neighbors.get(n.id)!][0]);
      show('guidance', !!t || !!other);
      show('compare', !!other);
      if (other) {
        compare.textContent = '对读《' + work(other).title + '》';
        compare.onclick = () => pair(n.id, other);
      }
      label('guide-name', t ? '导读' : '关联');
      const source = i < 0 ? t?.branch.from : t?.stops[i - 1]?.id;
      const reverse =
        pos.from && pos.from !== source
          ? index.relations.get(pairKey(pos.from, n.id))?.note
          : undefined;
      label('guide', t ? reverse || (i < 0 ? t.branch : t.stops[i]).guide : '');
      if (t) {
        if (t.branch.from === n.id)
          more.append(action('岔路 · ' + work(t.branch.id).title + ' →', () => jump(t.branch.id)));
        if (t.ending && i === t.stops.length - 1) {
          const end = t.ending;
          ending.append(text('p', '回看三句', 'eyebrow'));
          for (const line of end.lines) ending.append(action(line.quote, () => jump(line.id)));
          ending.append(
            action('沿着落叶读《' + work(end.next).title + '》 →', () => jump(end.next)),
          );
        }
      } else {
        for (const trail of index.trails.filter((item) => inTrail(item, n.id))) {
          more.append(
            action('进入漫游 · ' + trail.title + ' →', () => go(trailPosition(trail, n.id))),
          );
        }
      }
      related(n.id, t);
      announce(num + n.title);
    },
  };
}
