import { Swatches } from '../materials/Materials';
import { useState } from 'react';
import { yamlValue } from '@newmaybe/content/authoring';
import type { Workspace } from '../../lib/workspace';
import { copyText, fileText } from '../../lib/files';
import { displayName, ratios, themes, selectedText, type Work } from '../../lib/works';
import Body from './Body';
import Preview from './Preview';
function cardMarkdown(w: Work) {
  const fields: Record<string, string | string[]> =
    w.card === 'fragment'
      ? { pubDate: w.date, mood: w.mood, location: w.location }
      : {
          author: w.author,
          source: w.source,
          pubDate: w.date,
          tags: w.tags
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean),
          comment: w.showComment ? w.comment : '',
        };
  return [
    '---',
    ...Object.entries(fields)
      .filter(([, v]) => v !== '')
      .map(([k, v]) => k + ': ' + (k === 'pubDate' ? v : yamlValue(v))),
    '---',
    selectedText(w),
    '',
  ].join('\n');
}
export default function Pictures({ studio: s }: { studio: Workspace }) {
  const w = s.active!.work,
    poster = w.kind === 'poster',
    exc = w.card === 'excerpt';
  const [fallback, setFallback] = useState(false);
  function field(title: string, key: keyof Work, id?: string) {
    return (
      <label className="field">
        {title}
        <input
          id={id}
          type={key === 'date' ? 'date' : 'text'}
          placeholder={key === 'title' ? '海报大标题...' : undefined}
          value={String(w[key] ?? '')}
          onChange={(e) => s.edit({ [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <>
      <h1>{poster ? '新可能排版封面海报' : '念头/拾遗卡片生成器'}</h1>
      <div className="picture">
        <Preview w={w} />
        <div className="stack">
          {poster ? (
            <>
              {field('大标题', 'title', 'poster-title')}
              {field('副标题', 'subtitle', 'poster-subtitle')}
            </>
          ) : (
            <div className="actions">
              <button aria-pressed={!exc} onClick={() => s.edit({ card: 'fragment' })}>
                念头
              </button>
              <button aria-pressed={exc} onClick={() => s.edit({ card: 'excerpt' })}>
                拾遗
              </button>
            </div>
          )}
          {!poster && !exc && w.genre === '诗歌' && field('印在卡片上的诗题', 'title')}
          <Body
            studio={s}
            id={poster ? 'poster-quote' : exc ? 'card-exc-content' : 'card-frag-content'}
          />
          {poster ? (
            <>
              <div className="pair">
                {field('落款印章 · 取首字', 'stamp', 'poster-stamp')}
                {field('水印 · 取首字', 'watermark')}
              </div>
              <div className="actions">
                {(['left', 'center'] as const).map((align) => (
                  <button
                    key={align}
                    aria-pressed={w.align === align}
                    onClick={() => s.edit({ align })}
                  >
                    {align === 'left' ? '左对齐' : '居中'}
                  </button>
                ))}
              </div>
              <div className="options">
                {(Object.keys(ratios) as Work['ratio'][]).map((r) => (
                  <button key={r} aria-pressed={w.ratio === r} onClick={() => s.edit({ ratio: r })}>
                    {r} {ratios[r][2]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {exc ? (
                <>
                  <div className="pair">
                    {field('原作者', 'author', 'card-exc-author')}
                    {field('出处', 'source', 'card-exc-source')}
                  </div>
                  <label className="field">
                    随感
                    <textarea
                      rows={2}
                      id="card-exc-comment"
                      value={w.comment}
                      onChange={(e) => s.edit({ comment: e.target.value })}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={w.showComment}
                      onChange={() => s.edit({ showComment: !w.showComment })}
                    />{' '}
                    随感随卡片和 Markdown 导出
                  </label>
                  {field('标签 · 逗号分隔', 'tags', 'card-exc-tags')}
                </>
              ) : (
                <div className="pair">
                  {field('地点', 'location', 'card-frag-location')}
                  {field('心情', 'mood', 'card-frag-mood')}
                </div>
              )}
              {field('日期', 'date', exc ? 'card-exc-date' : 'card-frag-date')}
              <div className="actions">
                倍率
                {([1, 2, 3] as const).map((n) => (
                  <button key={n} aria-pressed={w.scale === n} onClick={() => s.edit({ scale: n })}>
                    {n} 倍
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="actions">
            {(Object.keys(themes) as Work['style'][])
              .filter((key) => poster || key !== 'sunset')
              .map((style) => (
                <button
                  key={style}
                  aria-pressed={w.style === style}
                  onClick={() => s.edit({ style })}
                >
                  {themes[style]}
                </button>
              ))}
          </div>
          <div className="actions">
            <button onClick={() => s.collect()}>收入新文集 ↗</button>
            <button onClick={() => s.fork(poster ? 'card' : 'poster', w.range)}>
              {poster ? '另做卡片' : '另做海报'}
            </button>
            <button onClick={() => s.fork('manuscript')}>提取完整原稿</button>
            {!poster && (
              <button
                onClick={async () => {
                  const md = cardMarkdown(w);
                  const msg = await copyText(md);
                  s.message(msg);
                  setFallback(msg !== '已复制');
                }}
              >
                复制 Markdown
              </button>
            )}
            <button onClick={() => fileText(displayName(w) + '.txt', w.body)}>下载全文</button>
          </div>
          <Swatches studio={s} />
          {fallback && (
            <textarea
              readOnly
              aria-label="手动复制 Markdown"
              value={cardMarkdown(w)}
              onFocus={(e) => e.target.select()}
            />
          )}
        </div>
      </div>
    </>
  );
}
