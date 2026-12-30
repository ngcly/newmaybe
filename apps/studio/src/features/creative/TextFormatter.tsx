import { useState } from 'react';
import { copyText, fileText } from '../../lib/files';
import { displayName, genres, type Work } from '../../lib/works';
import type { Workspace } from '../../lib/workspace';
import Body from './Body';
import { formatCjkText, formatForExport } from './text-formatter';
import type { ExportFormat } from './types';
const formats = { text: '纯文本', markdown: 'Markdown 引用', notion: 'Notion JSON' };
type Suggestion = { base: string; result: ReturnType<typeof formatCjkText>; skip: number[] };
const example = '今天读Astro7,很好。\n\n写下我的第一篇Newmaybe笔记。';
export default function TextFormatter({ studio: s }: { studio: Workspace }) {
  const w = s.active!.work,
    formatter = w.kind === 'formatter';
  const [draft, setDraft] = useState<Suggestion>();
  const [previous, setPrevious] = useState<[string, string]>();
  const [format, setFormat] = useState<ExportFormat>('text');
  const review = draft?.base === w.body ? draft : undefined;
  const lines = w.body.split('\n');
  const out = review?.result.output.split('\n') || [];
  const changes = out.flatMap((line, i) => (line !== lines[i] ? [i] : []));
  const skip = new Set(review?.skip);
  const chosen = out.map((line, i) => (skip.has(i) ? lines[i] : line)).join('\n');
  const display = review ? formatForExport(chosen, format) : '';
  const pieces = w.body.trim() ? w.body.trim().split(/\n[ \t]*\n+/) : [];
  const patch = (field: keyof Work, value: string) => s.edit({ [field]: value });
  function suggest() {
    setDraft({ base: w.body, result: formatCjkText(w.body, !formatter), skip: [] });
  }
  const md = [w.title ? '# ' + w.title : '', w.author, w.body, w.source, w.citation?.url]
    .filter(Boolean)
    .join('\n\n');
  return (
    <>
      <h1>{formatter ? '中英文混排排版优化' : '文字原稿'}</h1>
      <div className="writing">
        <div className="stack">
          {!formatter && (
            <>
              <div className="actions">
                {genres.map((genre) => (
                  <button
                    key={genre}
                    aria-pressed={genre === w.genre}
                    onClick={() => s.edit({ genre })}
                  >
                    {genre}
                  </button>
                ))}
              </div>
              {w.prompt && <blockquote>写作命题 {w.prompt}</blockquote>}
              <div className="pair">
                <label className="field">
                  作者
                  <input value={w.author} onChange={(e) => patch('author', e.target.value)} />
                </label>
                <label className="field">
                  日期
                  <input
                    type="date"
                    value={w.date}
                    onChange={(e) => patch('date', e.target.value)}
                  />
                </label>
              </div>
            </>
          )}
          <Body studio={s} id="manuscript" />
          <div className="actions">
            <button className="primary" disabled={!w.body.trim()} onClick={suggest}>
              {formatter ? '一键洗练排版' : '查看混排建议'}
            </button>
            {formatter && (
              <>
                <button
                  onClick={() => {
                    if (!w.body || confirm('用示例替换本稿？')) s.edit({ body: example });
                  }}
                >
                  填入示例
                </button>
                <button
                  onClick={() => {
                    if (confirm('清空当前文字？')) s.edit({ body: '' });
                  }}
                >
                  清空
                </button>
              </>
            )}
            {previous && previous[1] === w.body && (
              <button
                onClick={() => {
                  s.edit({ body: previous[0] });
                  setPrevious(undefined);
                  setDraft(undefined);
                }}
              >
                撤销排版
              </button>
            )}
          </div>
          {!formatter && (
            <>
              <label className="field">
                出处
                <input value={w.source} onChange={(e) => patch('source', e.target.value)} />
              </label>
              <label className="field">
                私人批注 · 不随导出发送
                <textarea
                  rows={2}
                  value={w.comment}
                  onChange={(e) => patch('comment', e.target.value)}
                />
              </label>
            </>
          )}
          <div className="actions">
            <button onClick={() => fileText(displayName(w) + '.txt', w.body)}>下载原稿 TXT</button>
            <button onClick={() => fileText(displayName(w) + '.md', md)}>下载原稿 Markdown</button>
          </div>
        </div>
        <section className="stack">
          <div className="actions">
            <button disabled={!w.body.trim()} onClick={() => s.fork('card', w.range)}>
              做卡片 ↗
            </button>
            <button disabled={!w.body.trim()} onClick={() => s.fork('poster', w.range)}>
              做海报 ↗
            </button>
            <button disabled={!w.body.trim()} onClick={() => s.collect()}>
              收入新文集 ↗
            </button>
            {formatter && <button onClick={() => s.fork('manuscript')}>另存为原稿</button>}
          </div>
          {review ? (
            <>
              <h2>排版建议</h2>
              <small>
                {review.result.stats?.spaces} 处间距 · {review.result.stats?.symbols} 处标点 ·{' '}
                {changes.length} 行变化
              </small>
              <div className="changes">
                {changes.map((i) => (
                  <label key={i}>
                    <input
                      type="checkbox"
                      checked={!skip.has(i)}
                      onChange={() => {
                        if (!skip.delete(i)) skip.add(i);
                        setDraft({ ...review, skip: [...skip] });
                      }}
                    />
                    <span>
                      第 {i + 1} 行 <del>{lines[i]}</del>
                      <br />
                      {out[i]}
                    </span>
                  </label>
                ))}
              </div>
              <div className="actions">
                <button
                  className="primary"
                  disabled={w.body === chosen}
                  onClick={() => {
                    setPrevious([w.body, chosen]);
                    s.edit({ body: chosen });
                    setDraft(undefined);
                  }}
                >
                  应用所选修改
                </button>
                <button onClick={() => setDraft(undefined)}>取消</button>
              </div>
              <div className="actions">
                {Object.entries(formats).map(([k, t]) => (
                  <button
                    key={k}
                    aria-pressed={format === k}
                    onClick={() => setFormat(k as ExportFormat)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <textarea
                className="proof-text"
                aria-label="排版结果"
                rows={7}
                readOnly
                value={display}
              />
              <div className="actions">
                <button onClick={async () => s.message(await copyText(display))}>
                  复制排版结果
                </button>
                <button
                  onClick={() =>
                    fileText(
                      displayName(w) +
                        '.' +
                        { text: 'txt', markdown: 'md', notion: 'json' }[format],
                      display,
                    )
                  }
                >
                  下载结果
                </button>
              </div>
            </>
          ) : (
            <article className="proof">
              <p className="kicker">
                {formatter ? '待排版' : w.genre} /
                {w.body.split('\n').filter((l) => l.trim()).length} 行 {pieces.length}{' '}
                {w.genre === '诗歌' ? '节' : '段'}
              </p>
              <h2>{w.title}</h2>
              <p className="proof-copy">{w.body || '写下第一行，文字会在这里展开。'}</p>
              <small>
                {w.author} {w.source}
              </small>
            </article>
          )}
        </section>
      </div>
    </>
  );
}
