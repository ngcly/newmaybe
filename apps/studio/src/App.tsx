import { lazy, Suspense, useSyncExternalStore } from 'react';
import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';
import { Workspace } from './lib/workspace';
import { attribution, kinds } from './lib/works';
import Sidebar from './components/Sidebar';
import CitationLine from './components/CitationLine';
import Library from './features/library/Library';
import './studio.css';
const Binding = lazy(() => import('./features/book/Binding'));
const Materials = lazy(() => import('./features/materials/Materials'));
const Pictures = lazy(() => import('./features/creative/Pictures'));
const Writer = lazy(() => import('./features/creative/TextFormatter'));
const Inspiration = lazy(() => import('./components/InspirationEngine'));
const Assets = lazy(() => import('./components/AssetGallery'));

// The incoming fragment is consumed once, before React's strict-mode remounts.
const studio = new Workspace();
function Bar() {
  const s = studio,
    d = s.active!,
    w = d.work;
  return (
    <>
      <div className="editor-bar">
        <div className="actions">
          <button onClick={() => s.go('library')}>← 作品库</button>
          <label className="work-name">
            {kinds[w.kind]}
            <input
              aria-label="作品名称"
              placeholder="作品名称"
              value={w.name ?? w.title}
              onChange={(e) =>
                s.edit({
                  [w.kind === 'poster' || w.kind === 'card' ? 'name' : 'title']: e.target.value,
                })
              }
            />
          </label>
        </div>
        <div className="actions">
          <span className="muted">
            {d.temporary
              ? '仅本页'
              : d.error
                ? '未保存'
                : d.dirty || d.saving
                  ? '正在保存…'
                  : w.rev
                    ? '已保存到本机'
                    : '编辑后保存到此浏览器'}
          </span>
          {!d.temporary && <button onClick={s.mode}>仅本次使用</button>}
          {!d.stale && (!w.rev || d.error || d.temporary) && (
            <button className="accent" onClick={s.keep} disabled={!!d.saving}>
              {d.error ? '重试保存' : '收入作品库'}
            </button>
          )}
          <button onClick={() => s.backup(w)}>备份</button>
          <button onClick={() => s.start(w.kind, {}, d.temporary)}>＋ 新建</button>
        </div>
      </div>
      {(d.error || d.temporary) && (
        <div className="actions safety">
          {d.error ? (
            <span role="alert">{d.error}</span>
          ) : (
            <span>仅在当前页面保留，离开前请下载备份或收入作品库。</span>
          )}
          {d.stale && <button onClick={() => s.fork(w.kind, w.range)}>另存副本</button>}
          <button onClick={() => s.discard(d)}>{d.stale ? '载入新版' : '放弃本页修改'}</button>
        </div>
      )}
      {w.parent && s.rows.find((r) => r.id === w.parent && r.state !== 'trashed') && (
        <button className="parent-link" onClick={() => s.open(w.parent!)}>
          ↖ 回到来源作品
        </button>
      )}
      {w.citation && (
        <div className="credit">
          <CitationLine citation={w.citation} />
          {w.body !== w.original && (
            <div className="actions">
              <span>原句已编辑，请核对署名。</span>
              <button
                onClick={() => {
                  if (confirm('用收到的文字、标题和署名替换当前内容？'))
                    s.edit({ body: w.original, ...attribution(w.citation!) });
                }}
              >
                恢复来稿
              </button>
              {w.source === attribution(w.citation, true).source ? (
                <span>已标作改写</span>
              ) : (
                <button onClick={() => s.edit(attribution(w.citation!, true))}>标作改写</button>
              )}
              <button
                onClick={() => {
                  if (!confirm('移除来稿、原作标题和来源记录？请为新作另行署名。')) return;
                  s.edit({
                    title: '',
                    author: '',
                    source: '',
                    subtitle: '',
                    stamp: '',
                    citation: undefined,
                    original: undefined,
                    genre: '散文',
                  });
                }}
              >
                转为个人创作并另署名
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
export default function App() {
  const s = studio;
  useSyncExternalStore(s.subscribe, s.snapshot);
  const d = s.active;
  return (
    <>
      <Sidebar studio={s} />
      <main className="frame studio">
        {s.notice && (
          <div className="actions safety" role="status">
            {s.notice}
            <button onClick={() => s.message('')}>关闭</button>
          </div>
        )}
        <Suspense fallback={<p role="status">正在打开工坊…</p>}>
          {d ? (
            <div key={d.work.id}>
              <Bar />
              {s.tab === 'book' ? (
                <Binding studio={s} />
              ) : s.tab === 'card' || s.tab === 'poster' ? (
                <Pictures studio={s} />
              ) : (
                <Writer studio={s} />
              )}
            </div>
          ) : s.tab === 'assets' ? (
            <>
              <Materials studio={s} />
              <Assets resolveSubdomain={resolve} />
            </>
          ) : s.tab === 'inspiration' ? (
            <Inspiration studio={s} resolveSubdomain={resolve} />
          ) : (
            <Library key={s.tab} studio={s} />
          )}
        </Suspense>
      </main>
    </>
  );
}
