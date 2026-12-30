import { usePhoto } from '../materials/photo';
import { useEffect, useRef, useState } from 'react';
import { selectedText, type Work } from '../../lib/works';
import { loadCanvasFonts } from '../../lib/canvas-fonts';
import { layout, paint, type Layout } from './card-canvas';
import { exportImages } from './image-output';

type Proof = {
  work: Work;
  plan: Layout;
  page: number;
  fallback: boolean;
  warning: string;
  adjusted: boolean;
};
export default function Preview({ w }: { w: Work }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState(0),
    [result, setResult] = useState<Proof>(),
    [message, setMessage] = useState('');
  const [task, setTask] = useState<AbortController>();
  const poster = w.kind === 'poster';
  const text = selectedText(w);
  const photo = usePhoto(w.image);
  useEffect(() => {
    let live = true;
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    async function render() {
      if (!ctx) {
        setMessage('无法使用画布，请先备份文字。');
        return;
      }
      const draw = () => {
        const plan = layout(ctx, w);
        const page = Math.min(plan.pages.length - 1, at);
        return { work: w, plan, page, ...paint(el, w, plan, page, photo) };
      };
      draw();
      const loaded = await loadCanvasFonts([
        [
          'normal 22px "Noto Serif SC"',
          [
            w.title,
            w.subtitle,
            text,
            w.date,
            w.mood,
            w.location,
            w.author,
            w.source,
            w.stamp,
            w.watermark,
            w.comment,
            '…—随感“ 0123456789/',
          ].join(''),
        ],
        ...(poster
          ? [['italic 20px "Cormorant Garamond"', 'newmaybe.com · Editorial Studio'] as const]
          : []),
      ]);
      if (!live) return;
      setResult({ ...draw(), fallback: !loaded });
      setMessage('');
    }
    void render().catch(() => {
      if (live) setMessage('无法生成预览，请保留原文并调整版式。');
    });
    return () => {
      live = false;
    };
  }, [w, at, poster, text, photo]);
  useEffect(() => () => task?.abort(), [task]);
  const ready = result?.work === w && result.page === Math.min(at, result.plan.pages.length - 1);
  const page = result?.page ?? 0;
  const pages = result?.plan.pages ?? [];
  const blocked = (!!w.image && !photo) || !ready || !!result?.warning || !text.trim() || !!task;
  async function output(all: boolean) {
    if (!ready || !result || blocked) return;
    const control = new AbortController();
    setTask(control);
    setMessage('正在制作图片…');
    try {
      await exportImages(w, result.plan, all ? null : page, control.signal, photo);
      setMessage('图片已生成，请在浏览器中查看下载。');
    } catch {
      setMessage(control.signal.aborted ? '已取消导出。' : '生成失败，请检查文字长度或降低倍率。');
    } finally {
      setTask(undefined);
    }
  }
  return (
    <section
      className="print-pane stack"
      id={poster ? 'poster-preview' : 'card-preview'}
      aria-label="预览与导出"
    >
      <div className="artboard">
        <canvas ref={canvas} aria-label="成图预览" role="img" />
      </div>
      {photo === null && <small role="alert">图片无法读取，请重新选择或移除。</small>}
      {!text.trim() && <small>在正文中写下或粘贴文字，就能预览和导出图片。</small>}
      {result && (
        <>
          <div className="actions">
            <small>
              {result.plan.width * (poster ? 1 : w.scale)} ×{' '}
              {result.plan.height * (poster ? 1 : w.scale)} px
            </small>
            {pages.length > 1 && (
              <>
                <button disabled={!page} onClick={() => setAt(page - 1)}>
                  ← 上一张
                </button>
                <span>
                  {page + 1} / {pages.length}
                </span>
                <button disabled={page === pages.length - 1} onClick={() => setAt(page + 1)}>
                  下一张 →
                </button>
              </>
            )}
          </div>
          <p className="accent" role="status">
            {result.warning || (result.adjusted ? '标题已自动缩小以适应画幅。' : '')}
          </p>
          {pages.length > 1 && (
            <p className="muted">
              共 {result.plan.lines.filter((x) => x.trim()).length} 行，当前展示{' '}
              {pages[page].filter((x) => x.trim()).length} 行。已按
              {w.genre === '诗歌' ? '诗节' : '段落'}分为 {pages.length} 张，完整下载请选组图。
            </p>
          )}
          {result.fallback && <small>部分字体不可用，已按本机字体排版，请核对预览后下载。</small>}
          <div className="actions">
            {pages.length > 1 && (
              <button className="primary" disabled={blocked} onClick={() => output(true)}>
                导出全部组图 ZIP
              </button>
            )}
            <button
              className={pages.length > 1 ? '' : 'primary'}
              disabled={blocked}
              onClick={() => output(false)}
            >
              {pages.length > 1
                ? '仅导出第 ' + (page + 1) + ' 张 PNG'
                : poster
                  ? '下载海报 PNG'
                  : '导出卡片图片 PNG'}
            </button>
            {task && <button onClick={() => task.abort()}>取消导出</button>}
          </div>
          <details>
            <summary>校对当前画面文字</summary>
            <p className="proof-copy">{pages[page].join('\n')}</p>
          </details>
        </>
      )}
      {message && <span role="status">{message}</span>}
    </section>
  );
}
