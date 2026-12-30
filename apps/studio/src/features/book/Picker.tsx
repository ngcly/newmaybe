import { useState } from 'react';
import { entry, snapshot, forms, type Entry } from '../../lib/book';
import type { Workspace } from '../../lib/workspace';
import { displayName } from '../../lib/works';
import { publicEntries } from './selection';

export default function Picker({
  studio: s,
  insert,
}: {
  studio: Workspace;
  insert: (items: Entry[]) => void;
}) {
  const [tab, change] = useState('本机'),
    [search, query] = useState(''),
    [pool, list] = useState<Entry[]>(),
    [loading, wait] = useState(false);
  const [selected, choose] = useState<string[]>([]);
  const [draft, set] = useState(() => entry());
  const source = tab === '站内';
  async function load() {
    wait(true);
    try {
      list(await publicEntries(AbortSignal.timeout(10000)));
    } catch {
      s.message('公开原文暂时无法读取，可以重试或粘贴。');
    } finally {
      wait(false);
    }
  }
  const candidates = source
    ? (pool || []).map((i) => ({ id: i.id, title: i.title, scope: i.form + ' · 整篇' }))
    : s.rows
        .filter((r) => r.kind !== 'book' && r.state !== 'trashed')
        .map((r) => ({
          id: r.id,
          title: displayName(r),
          scope: (s.cached(r.id)?.temporary ? '仅本页 · ' : '') + (r.author || '本机稿件'),
        }));
  return (
    <div className="stack picker">
      <div className="actions">
        {['本机', '站内', '粘贴'].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              change(t);
              choose([]);
              query('');
              if (t === '站内' && !pool) void load();
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === '粘贴' ? (
        <>
          <label className="field">
            篇名
            <input value={draft.title} onChange={(e) => set({ ...draft, title: e.target.value })} />
          </label>
          <select
            aria-label="文字类型"
            value={draft.form}
            onChange={(e) => set({ ...draft, form: e.target.value as Entry['form'] })}
          >
            {forms.slice(0, 4).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <label className="field">
            粘贴正文
            <textarea
              rows={8}
              value={draft.body}
              onChange={(e) => set({ ...draft, body: e.target.value })}
            />
          </label>
          <button className="primary" disabled={!draft.body.trim()} onClick={() => insert([draft])}>
            加入本册
          </button>
        </>
      ) : (
        <>
          <small>
            {source
              ? '主站公开文章和念头。保留诗行，去掉行尾的 Markdown 换行标记，其他标记按纯文本保留。'
              : '按勾选顺序收入副本。已划选的稿件只收选段，不带私人批注。'}
          </small>
          <input
            type="search"
            aria-label="查找篇目"
            placeholder="查找篇目"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          {loading ? (
            '正在读取…'
          ) : source && !pool ? (
            <button onClick={load}>重新读取</button>
          ) : !candidates.length ? (
            <p>还没有稿件，可以粘贴或从站内选稿。</p>
          ) : (
            <div className="pool">
              {candidates
                .filter((i) => i.title.includes(search))
                .map((i) => (
                  <label key={i.id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(i.id)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...selected, i.id]
                            : selected.filter((id) => id !== i.id),
                        )
                      }
                    />
                    <span>
                      {i.title}
                      <small>{i.scope}</small>
                    </span>
                  </label>
                ))}
            </div>
          )}
          <button
            className="primary"
            disabled={!selected.length || loading}
            onClick={async () => {
              const d = s.active;
              if (
                !d?.temporary &&
                selected.some((id) => s.cached(id)?.temporary) &&
                !confirm('选中的仅本页文字将随文集保存到本机。继续吗？')
              )
                return;
              try {
                const picks = await Promise.all(
                  selected.map(async (id) => {
                    if (source) return pool!.find((i) => i.id === id)!;
                    const work = await s.load(id);
                    if (!work || work.state === 'trashed') throw Error();
                    return snapshot(work);
                  }),
                );
                if (d === s.active) insert(picks);
              } catch {
                s.message('选稿已被移除或读取失败，请刷新后重试。');
              }
            }}
          >
            加入本册（{selected.length}）
          </button>
        </>
      )}
    </div>
  );
}
