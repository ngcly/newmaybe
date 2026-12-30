import { useState } from 'react';
import { forms, snapshot, type Entry } from '../../lib/book';
import type { Workspace } from '../../lib/workspace';
import { paginate, type Plan, type Measure } from './layout';
import { publicEntries } from './selection';

interface Props {
  studio: Workspace;
  item: Entry;
  index: number;
  plan: Plan;
  measure: Measure;
  edit: (v: Partial<Entry>) => void;
  remove: () => void;
}
export default function Editor({ studio: s, item: i, index, edit, remove, measure, plan }: Props) {
  const b = s.active!.work.book!,
    next = b.items[index + 1];
  const [updated, set] = useState<Entry>();
  const [notice, say] = useState('');
  const local = i.workId && s.rows.find((r) => r.id === i.workId && r.state !== 'trashed');
  const changed = local && local.rev !== i.revision;
  const proposal = updated && {
    ...i,
    ...updated,
    id: i.id,
    start: i.start,
    mate: i.mate,
    vertical: i.vertical,
    size: i.size,
    edited: updated.edited ?? false,
  };
  const diff =
    proposal && paginate({ ...b, items: b.items.map((p) => (p === i ? proposal : p)) }, measure);
  async function compare() {
    try {
      let fresh: Entry | undefined;
      if (i.publicId)
        fresh = (await publicEntries(AbortSignal.timeout(10000))).find(
          (x) => x.publicId === i.publicId && x.citation?.url === i.citation?.url,
        );
      else if (i.workId) {
        const w = await s.load(i.workId);
        if (w && w.state !== 'trashed') fresh = snapshot(w);
      }
      if (!fresh) throw Error();
      set(fresh);
      say('');
    } catch {
      say('来源已移除或暂时无法核对。书中副本已保留。');
    }
  }
  return (
    <div className="stack">
      <small>
        书中副本 · {i.scope}
        {i.edited ? ' · 已编辑' : ''}
      </small>
      {i.citation && (
        <a href={i.citation.url} target="_blank" rel="noopener noreferrer">
          原文 · {i.citation.title} ↗
        </a>
      )}
      {(i.workId || i.publicId) && (
        <button className="accent" onClick={compare}>
          {changed ? '原稿有新版 · 查看差异' : '对照原稿'}
        </button>
      )}
      {notice && <small role="status">{notice}</small>}
      {proposal && diff && (
        <div className="stack revision">
          <p>
            全书 {plan.pages.length} 页 → {diff.pages.length} 页
          </p>
          {[i, proposal].map((v, k) => (
            <div key={k}>
              {k ? '来源稿' : '本版'} · {v.title} {v.author} {v.source}
              <pre>{v.body}</pre>
            </div>
          ))}
          <div className="actions">
            <button
              onClick={() => {
                edit(proposal);
                set(undefined);
              }}
            >
              更新此篇
            </button>
            <button
              onClick={() => {
                if (proposal.revision !== undefined) edit({ revision: proposal.revision });
                set(undefined);
              }}
            >
              保留本版
            </button>
          </div>
        </div>
      )}
      <label className="field">
        篇名
        <input value={i.title} onChange={(e) => edit({ title: e.target.value })} />
      </label>
      <label className="field">
        类型
        <select
          value={i.form}
          onChange={(e) => edit({ form: e.target.value as Entry['form'], vertical: false })}
        >
          {forms
            .filter((t) => i.form === '留白' || t !== '留白')
            .map((t) => (
              <option key={t}>{t}</option>
            ))}
        </select>
      </label>
      {i.form !== '留白' && (
        <>
          <label className="field">
            书中正文
            <textarea
              rows={7}
              value={i.body}
              onChange={(e) => edit({ body: e.target.value, edited: !!(i.citation || i.workId) })}
            />
          </label>
          <label className="field">
            作者
            <input value={i.author} onChange={(e) => edit({ author: e.target.value })} />
          </label>
          <label className="field">
            出处或地点
            <input value={i.source} onChange={(e) => edit({ source: e.target.value })} />
          </label>
          <label className="field">
            日期
            <input type="date" value={i.date} onChange={(e) => edit({ date: e.target.value })} />
          </label>
        </>
      )}
      <label className="field">
        起页
        <select
          value={i.start}
          onChange={(e) =>
            edit({
              start: e.target.value as Entry['start'],
              mate: e.target.value === 'pair' ? next?.id : undefined,
            })
          }
        >
          <option value="auto">顺序起页</option>
          <option value="right">另起右页</option>
          <option value="pair" disabled={!next}>
            与下一篇对页
          </option>
        </select>
      </label>
      <label className="field">
        本篇字号
        <select value={i.size} onChange={(e) => edit({ size: +e.target.value })}>
          <option value="0">随全书</option>
          {[14, 16, 18].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {i.form === '诗歌' && (
        <label>
          <input
            type="checkbox"
            checked={i.vertical}
            onChange={(e) => edit({ vertical: e.target.checked })}
          />
          短诗竖排
        </label>
      )}
      <div className="actions">
        <button onClick={() => edit({ size: 0, vertical: false, start: 'auto', mate: undefined })}>
          恢复默认排版
        </button>
        <button onClick={remove}>移出本册</button>
      </div>
    </div>
  );
}
