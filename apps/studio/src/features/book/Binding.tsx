import { useEffect, useMemo, useRef, useState } from 'react';
import type { Workspace } from '../../lib/workspace';
import { entry, type Entry, type Book } from '../../lib/book';
import { meter, paginate, label, type Problem } from './layout';
import { loadCanvasFonts } from '../../lib/canvas-fonts';
import { usePhoto } from '../materials/photo';
import Editor from './Editor';
import Picker from './Picker';
import Settings from './Settings';
import Proof from './Proof';
import './binding.css';

export default function Binding({ studio: s }: { studio: Workspace }) {
  const w = s.active!.work,
    b = w.book!,
    items = b.items;
  const [focus, pick] = useState(items[0]?.id),
    [panel, show] = useState(items.length ? '编次' : '选稿'),
    [at, jump] = useState(1);
  const [editing, toggle] = useState(!items.length);
  // A preflight result only applies to the version that was sent to print.
  const [checked, report] = useState<{ updated: number; errors: Problem[] }>();
  const [metrics, setMetrics] = useState(() => ({ measure: meter(), ready: '', fallback: false }));
  const photo = usePhoto(w.image);
  const fonts = useMemo(
    () =>
      [
        w.title,
        w.author,
        w.stamp,
        w.subtitle,
        b.note,
        b.prompt,
        b.back,
        ...items.flatMap((i) => [i.title, i.author, i.source, i.body]),
        '目次封面文字来处编者按书写留给你的一页坊 0123456789',
      ].join(''),
    [b, w.title, w.author, w.stamp, w.subtitle, items],
  );
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void loadCanvasFonts([['normal 16px "Noto Serif SC"', fonts]]).then((ok) => {
        if (current)
          setMetrics((m) => ({ measure: ok ? meter() : m.measure, ready: fonts, fallback: !ok }));
      });
    }, 125);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [fonts]);
  const plan = useMemo(() => paginate(b, metrics.measure), [b, metrics.measure]);
  const n = Math.min(at, plan.pages.length);
  const page = plan.pages[n - 1];
  const index = items.findIndex((i) => i.id === focus);
  const item = items[index];
  const dragged = useRef(-1);
  const issues: Problem[] = [...plan.issues];
  if (!w.title.trim()) issues.unshift({ page: 1, label: '请填写作品名称作为书名' });
  if (!items.length) issues.push({ page: 2, label: '请先选稿' });
  if (photo === null) issues.push({ page: 1, label: '图片无法读取，请更换或移除' });
  function patch(change: Partial<Book>, id?: string) {
    const book = { ...b, ...change };
    s.edit({ book });
    if (id) {
      pick(id);
      jump(paginate(book, metrics.measure).starts.get(id) ?? 1);
    }
  }
  function insert(added: Entry[]) {
    if (!added.length) return;
    if (items.length + added.length > 500) return s.message('每册最多 500 篇。');
    patch({ items: items.concat(added) }, added[0].id);
    show('编次');
    toggle(false);
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    const next = [...items],
      moved = next.splice(from, 1)[0];
    next.splice(to, 0, moved);
    patch({ items: next }, moved.id);
  }
  function go(p: number) {
    jump(p);
    toggle(false);
    const target = plan.pages[p - 1]?.item;
    if (target) pick(target.id);
  }
  function activate(p: string) {
    show(p);
    toggle(true);
    if (p === '版式') jump(1);
    else if (p === '篇目' && item) jump(plan.starts.get(item.id) ?? n);
  }
  const all = checked?.updated === w.updated ? issues.concat(checked.errors) : issues;
  return (
    <div className="binding">
      <div className="bind-heading">
        <h1>编一本书</h1>
        <span className="muted">
          A5 ／ {items.length} 篇 · {plan.pages.length} 页
        </span>
        <div className="actions">
          {!items.length && (
            <button disabled={s.busy} onClick={s.tryBook}>
              试排这本书
            </button>
          )}
          <button onClick={() => activate('选稿')}>＋ 选稿</button>
          <button className="mobile-bind" onClick={() => toggle(!editing)}>
            {editing ? '看校样' : '编辑书稿'}
          </button>
        </div>
      </div>
      <div className="bind-grid" data-edit={editing}>
        <aside className="bind-panel">
          <div className="actions bind-tabs">
            {['编次', '选稿', '篇目', '版式'].map((t) => (
              <button
                key={t}
                disabled={t === '篇目' && !item}
                aria-pressed={panel === t}
                onClick={() => activate(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {panel === '编次' ? (
            <div className="sequence">
              <button onClick={() => activate('版式')}>
                封面与编者按 <span>01</span>
              </button>
              <button onClick={() => go(2)}>
                目次 <span>02</span>
              </button>
              {items.map((i, k) => (
                <div
                  key={i.id}
                  className="spine-row"
                  draggable
                  onDragStart={() => {
                    dragged.current = k;
                  }}
                  onDragEnd={() => {
                    dragged.current = -1;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    move(dragged.current, k);
                    dragged.current = -1;
                  }}
                  data-active={page.item === i}
                >
                  <button
                    onClick={() => {
                      go(plan.starts.get(i.id) ?? 1);
                    }}
                  >
                    <small>
                      {i.form}
                      {i.start === 'pair' ? ' · 对页' : ''} {plan.starts.get(i.id)} 页
                    </small>
                    {label(i)}
                  </button>
                  <button
                    title="上移"
                    aria-label={'上移 ' + label(i)}
                    disabled={!k}
                    onClick={() => move(k, k - 1)}
                  >
                    ↑
                  </button>
                  <button
                    title="下移"
                    aria-label={'下移 ' + label(i)}
                    disabled={k === items.length - 1}
                    onClick={() => move(k, k + 1)}
                  >
                    ↓
                  </button>
                  <button
                    aria-label={'编辑 ' + label(i)}
                    onClick={() => {
                      pick(i.id);
                      show('篇目');
                      jump(plan.starts.get(i.id) ?? 1);
                    }}
                  >
                    编辑
                  </button>
                </div>
              ))}
              {plan.pages.map(
                (p, k) =>
                  ['文字来处', '留给你的一页', '封底'].includes(p.kind) && (
                    <button key={k} onClick={() => go(k + 1)}>
                      {p.title}
                      <span>{k + 1}</span>
                    </button>
                  ),
              )}
              <div className="actions">
                {(['分辑', '序言', '留白'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      insert([entry(t)]);
                      if (t !== '留白') show('篇目');
                    }}
                  >
                    ＋ {t}
                  </button>
                ))}
              </div>
            </div>
          ) : panel === '版式' ? (
            <Settings studio={s} patch={patch} />
          ) : panel === '选稿' ? (
            <Picker studio={s} insert={insert} />
          ) : (
            item && (
              <Editor
                key={item.id}
                studio={s}
                item={item}
                index={index}
                plan={plan}
                measure={metrics.measure}
                edit={(delta) => {
                  const next = items.map((i) => (i === item ? { ...i, ...delta } : i));
                  patch({ items: next }, item.id);
                }}
                remove={() => {
                  if (!confirm('从本册移除这篇副本？')) return;
                  const next = items.filter((i) => i !== item);
                  patch({ items: next }, next[Math.min(index, next.length - 1)]?.id);
                  show(next.length ? '编次' : '选稿');
                }}
              />
            )
          )}
        </aside>
        <div className="book-stage">
          <Proof
            work={w}
            plan={plan}
            photo={photo?.src}
            n={n}
            go={go}
            ready={metrics.ready === fonts && (!w.image || !!photo)}
            valid={!issues.length}
            report={report}
          />
          {all.length > 0 && (
            <div className="book-issues" role="alert">
              {all.map((issue, k) => (
                <div key={k}>
                  <button onClick={() => go(issue.page)}>
                    第 {issue.page} 页 · {issue.label} ↗
                  </button>
                  {issue.fix !== undefined && (
                    <button
                      onClick={() => {
                        const copy = [...items];
                        copy.splice(issue.fix!, 0, entry('留白'));
                        patch({ items: copy }, items[issue.fix!].id);
                      }}
                    >
                      补一页留白
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {metrics.fallback && <small>部分字体不可用，已按本机字体分页，请核对校样。</small>}
        </div>
      </div>
    </div>
  );
}
