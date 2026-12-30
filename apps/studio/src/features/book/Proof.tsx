import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Work } from '../../lib/works';
import { width, height, number, type Plan, type Problem } from './layout';
import Sheet from './Sheet';

interface Edition {
  work: Work;
  plan: Plan;
  photo?: string;
}
interface Props extends Edition {
  n: number;
  go: (page: number) => void;
  ready: boolean;
  valid: boolean;
  report: (result: { updated: number; errors: Problem[] }) => void;
}

function checkPages(root: HTMLElement) {
  const errors: Problem[] = [];
  for (const page of root.querySelectorAll<HTMLElement>('.sheet')) {
    const overflow = [...page.querySelectorAll<HTMLElement>('[data-fit]')].some(
      (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
    );
    if (overflow)
      errors.push({
        page: Number(page.dataset.page),
        label: '文字超出纸面，请缩短题签、编者按或署名，或调整字号',
      });
  }
  return errors;
}
export default function Proof({ work, plan, photo, n, go, ready, valid, report }: Props) {
  const ref = useRef<HTMLDivElement>(null),
    printable = useRef<HTMLDivElement>(null);
  const [available, resize] = useState(0),
    [view, set] = useState('单页'),
    [zoom, scale] = useState(1);
  const [frozen, freeze] = useState<Edition>();
  const [message, say] = useState('');
  const pages = plan.pages,
    page = pages[n - 1];
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => resize(e.contentRect.width));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!frozen) return;
    const { updated } = frozen.work;
    let active = true;
    const done = () => freeze(undefined);
    async function output() {
      const root = printable.current!;
      await Promise.all([...root.querySelectorAll('img')].map((image) => image.decode()));
      await document.fonts.ready;
      if (!active) return;
      const errors = checkPages(root);
      report({ updated, errors });
      if (errors.length) {
        done();
        return;
      }
      window.addEventListener('afterprint', done, { once: true });
      window.print();
    }
    void output().catch(() => {
      if (active) {
        say('校样未完成，请检查图片或字体后重试。');
        done();
      }
    });
    return () => {
      active = false;
      window.removeEventListener('afterprint', done);
    };
  }, [frozen, report]);
  const spread = view === '对页' && available >= 510;
  const start = spread && n !== 1 ? n - (n % 2) : n;
  const pair = spread && start !== 1 && start < pages.length;
  const ratio = Math.min(1, (available || 400) / (pair ? 2 * width : width)) * zoom;
  const target = spread ? start + (n === 1 ? 1 : 2) : n + 1;
  return (
    <>
      <div className="actions proof-controls">
        <select aria-label="前往书页" value={n} onChange={(e) => go(+e.target.value)}>
          {pages.map((p, k) => (
            <option key={k} value={k + 1}>
              {number(k + 1)} {p.title}
            </option>
          ))}
        </select>
        {['单页', '对页', '文字'].map((t) => (
          <button
            key={t}
            aria-pressed={view === t}
            disabled={t === '对页' && available < 510}
            onClick={() => {
              set(t);
              scale(1);
            }}
          >
            {t}
          </button>
        ))}
        <select aria-label="校样缩放" value={zoom} onChange={(e) => scale(+e.target.value)}>
          {[0.75, 1, 1.25, 1.5, 2].map((v) => (
            <option key={v} value={v}>
              {v === 1 ? '适合' : v * 100 + '%'}
            </option>
          ))}
        </select>
      </div>
      <div className="proof-mat" ref={ref}>
        {view === '文字' ? (
          <div className="readback">
            {page.item && page.part ? (
              <>
                <h2>{page.title}</h2>
                <p>{page.item.body.slice(page.part.from, page.part.to)}</p>
                <small>
                  {page.item.author} {page.item.source} {page.item.date}
                </small>
              </>
            ) : (
              <Sheet work={work} photo={photo} n={n} plan={plan} jump={go} />
            )}
          </div>
        ) : (
          <div
            className="proof-width"
            style={{ width: width * ratio * (pair ? 2 : 1), height: height * ratio }}
          >
            <div style={{ transform: 'scale(' + ratio + ')' }} className="spread">
              {(pair ? [start, start + 1] : [start]).map((k) => (
                <Sheet key={k} work={work} photo={photo} n={k} plan={plan} jump={go} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="actions leaf-nav">
        <button disabled={start <= 1} onClick={() => go(Math.max(1, start - (spread ? 2 : 1)))}>
          ← 上一页
        </button>
        <span>
          {number(start)}
          {pair ? ' – ' + number(start + 1) : ''} / {pages.length}
        </span>
        <button disabled={target > pages.length} onClick={() => go(target)}>
          下一页 →
        </button>
        <button
          className="primary"
          disabled={!ready || !valid || !!frozen}
          onClick={() => {
            say('');
            freeze({ work, plan, photo });
          }}
        >
          打印 / 存为 PDF
        </button>
        {frozen && <button onClick={() => freeze(undefined)}>结束打印</button>}
      </div>
      <small>
        {message ||
          '请选 A5、原尺寸、无边距，关闭页眉页脚，开启背景图形。逐页输出，含所选署名和出处。'}
      </small>
      {frozen &&
        createPortal(
          <div className="print-book" ref={printable}>
            {frozen.plan.pages.map((_, k) => (
              <Sheet {...frozen} key={k} n={k + 1} />
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
