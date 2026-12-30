import { useState, useRef } from 'react';
import { displayName, kinds, type Summary } from '../../lib/works';
import { fileText } from '../../lib/files';
import type { Workspace } from '../../lib/workspace';
import { tools } from '../../lib/tools';

const marks = [
  'M9 37h30M12 29l3-8L33 3l5 5-18 18zM30 6l5 5',
  'M4 9h35v25H4zM10 16h20M10 21h13M29 28h4',
  'M10 3h24v36H10zM16 9h5M16 14h12M16 19h9M24 28h4v4h-4z',
  'M22 11Q15 5 4 8v27q9-3 18 3 9-6 18-3V8q-11-3-18 3v27M9 15h8m-8 6h8m10-6h8m-8 6h8',
  'M6 9h20M6 17h32M6 25h20M6 33h32M31 6l4 3-4 3M35 9h-3',
];
const states = { normal: '作品', archived: '已归档', trashed: '废纸篓' };
const sample =
  '窗檐上，雨停了好一会儿。\n一滴水还在犹豫，\n要不要落下来。\n\n我也把笔悬在纸上，\n等它先写。';
function Rain() {
  return (
    <svg className="desk-art" viewBox="0 0 480 260" aria-hidden="true">
      <circle cx="287" cy="116" r="86" fill="var(--paper)" />
      <g fill="none" stroke="currentColor" strokeWidth=".75">
        {Array.from({ length: 54 }, (_, i) => (
          <path
            key={i}
            opacity={0.18 + (i % 7) * 0.08}
            d={
              'M' +
              (36 + ((i * 97) % 434)) +
              ' ' +
              (((i * 139) % 188) - 25) +
              ' l-6 ' +
              (9 + ((i * 43) % 35))
            }
          />
        ))}
        {Array.from({ length: 20 }, (_, i) => (
          <path
            key={i}
            opacity=".55"
            d={
              'M-3 ' +
              (205 + i * 2) +
              ' Q 88 ' +
              (198 + i * 2) +
              ' 160 ' +
              (170 + i * 3.5) +
              ' T 335 ' +
              (190 + i * 1.8) +
              ' T 488 ' +
              (142 + i * 3)
            }
          />
        ))}
        {[1, 2, 3].map((x) => (
          <ellipse key={x} cx="304" cy="228" rx={x * 41} ry={x * 6} />
        ))}
      </g>
    </svg>
  );
}
function Home({ s, first }: { s: Workspace; first?: Summary }) {
  return (
    <>
      <section className="desk">
        <div>
          <p className="kicker">{first ? '继续编辑' : '创作工坊'}</p>
          <h1>{first ? displayName(first) : '从一页白纸开始'}</h1>
          <p className="muted">
            {first ? kinds[first.kind] + ' · ' + when(first) : '写下一段文字，选几行做成一张卡片。'}
          </p>
          <div className="actions">
            <button
              className="primary"
              onClick={() => (first ? s.open(first.id) : s.start('manuscript'))}
            >
              {first ? '打开作品' : '写作或粘贴文字'} →
            </button>
            {first ? (
              <button onClick={() => s.go('library')}>浏览全部</button>
            ) : (
              <button onClick={() => s.start('manuscript', { title: '等雨', body: sample })}>
                试排一首诗
              </button>
            )}
            <button onClick={() => s.tryBook()} disabled={s.busy}>
              试排这本书
            </button>
          </div>
        </div>
        <Rain />
      </section>
      <div className="section-head">
        <h2>新建作品</h2>
        <label>
          <input type="checkbox" checked={s.temporary} onChange={s.mode} /> 仅本次使用
        </label>
      </div>
      <div className="new-tools">
        {tools.map(([key, title, description, label], i) => (
          <button key={key} aria-label={'新建' + label} onClick={() => s.start(key)}>
            <svg
              viewBox="0 0 44 44"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <path d={marks[i]} />
            </svg>
            <span>
              {title}
              <small>{description}</small>
            </span>
            <span aria-hidden="true">＋</span>
          </button>
        ))}
      </div>
    </>
  );
}
const when = (w: Summary) =>
  w.updated
    ? new Date(w.updated).toLocaleString('zh-CN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '旧稿';
function Row({ r, s }: { r: Summary; s: Workspace }) {
  const d = s.cached(r.id);
  return (
    <li className="work-row">
      <span className="muted">{kinds[r.kind]}</span>
      <div>
        {r.state === 'trashed' ? (
          displayName(r)
        ) : (
          <button className="row-title" onClick={() => s.open(r.id)}>
            {displayName(r)}
          </button>
        )}
        <small>
          {d?.error ? '未保存' : d?.temporary ? '仅本页' : r.legacy ? '待确认旧稿' : r.author}
        </small>
      </div>
      <time>{when(r)}</time>
      <div className="actions">
        <button onClick={() => s.backup(r)}>备份</button>
        {r.state !== 'trashed' ? (
          <>
            <button onClick={() => s.change(r, 'copy')}>复制</button>
            <details
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }}
            >
              <summary>更多</summary>
              <div className="row-options">
                <button onClick={() => s.change(r, 'rename')}>重命名</button>
                <button onClick={() => s.change(r, r.state === 'archived' ? 'normal' : 'archived')}>
                  {r.state === 'archived' ? '取消归档' : '归档'}
                </button>
                <button onClick={() => s.change(r, 'trashed')}>移入废纸篓</button>
              </div>
            </details>
          </>
        ) : (
          <>
            <button onClick={() => s.change(r, 'normal')}>恢复</button>
            <button onClick={() => s.change(r, 'delete')}>永久删除</button>
          </>
        )}
      </div>
    </li>
  );
}
export default function Library({ studio: s }: { studio: Workspace }) {
  const [state, setState] = useState('normal'),
    [kind, setKind] = useState(''),
    [query, setQuery] = useState(''),
    [alpha, setAlpha] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const home = s.tab === 'home';
  const rows = s.rows.filter(
    (w) =>
      w.state === state &&
      (!kind || w.kind === kind) &&
      [w.name, w.title, w.author, w.source]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (alpha) rows.sort((a, b) => displayName(a).localeCompare(displayName(b), 'zh-CN'));
  return (
    <div className="library">
      {s.legacy.length > 0 && (
        <section className="legacy">
          <h2>找到 {s.legacy.length} 份旧暂存</h2>
          <p>
            请先关闭旧版工坊页面，下载并妥善保管包含私人内容的原始备份。迁移为独立作品后，将逐份核对并清理对应旧暂存。无法读取的内容会保留。
          </p>
          <div className="actions">
            <button onClick={() => fileText('studio-legacy.json', JSON.stringify(s.legacy))}>
              下载旧稿原始备份
            </button>
            <button className="primary" onClick={s.importOld} disabled={s.busy}>
              迁入作品库
            </button>
          </div>
        </section>
      )}
      {home ? (
        <Home first={rows[0]} s={s} />
      ) : (
        <div className="section-head">
          <h1>我的作品</h1>
          <button className="primary" onClick={() => s.go('home')}>
            ＋ 新建作品
          </button>
        </div>
      )}
      {home ? (
        <div className="section-head">
          <h2>最近编辑</h2>
          <button onClick={() => s.go('library')}>全部作品 →</button>
        </div>
      ) : (
        <div className="filters actions">
          {Object.entries(states).map(([k, t]) => (
            <button key={k} aria-pressed={k === state} onClick={() => setState(k)}>
              {t}
            </button>
          ))}
          <input
            type="search"
            placeholder="标题、作者或出处"
            aria-label="查找作品"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="作品类型" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">所有类型</option>
            {Object.entries(kinds).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
          <button onClick={() => setAlpha(!alpha)}>{alpha ? '按名称 ↑' : '最近修改 ↓'}</button>
        </div>
      )}
      <ul className="rows">
        {rows.slice(0, home ? 4 : undefined).map((r) => (
          <Row r={r} s={s} key={r.id} />
        ))}
      </ul>
      {!rows.length && (
        <p className="quiet">
          {home
            ? '开始编辑后，作品会出现在这里。'
            : query || kind
              ? '没有匹配作品，试试其他关键词或类型。'
              : '这里还没有作品。'}
        </p>
      )}
      <div className="backup actions">
        <span>仅保存在此浏览器，不同步到云端。</span>
        <button disabled={s.busy} onClick={() => s.backup()}>
          完整备份
        </button>
        <button disabled={s.busy} onClick={() => input.current?.click()}>
          恢复备份
        </button>
        <button onClick={s.refresh}>刷新作品库</button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json"
          aria-label="选择工坊备份"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void s.restore(file);
          }}
        />
      </div>
    </div>
  );
}
