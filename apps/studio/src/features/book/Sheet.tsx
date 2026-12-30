import { light } from '@newmaybe/design-tokens';
import type { Work } from '../../lib/works';
import { label, number, type Plan } from './layout';
import type { CSSProperties } from 'react';
import './paper.css';

function Rain({ back }: { back: boolean }) {
  return (
    <svg viewBox="0 0 559 793" className="rain-print" aria-hidden="true">
      {!back && <circle cx="185" cy="297" r="116" fill="var(--sheet)" opacity=".86" />}
      <g fill="none" stroke="currentColor">
        {Array.from({ length: 104 }, (_, n) => (
          <path
            key={n}
            d={
              'M' +
              ((n * 251) % 560) +
              ' ' +
              (((n * 509) % 602) - 55) +
              'l-9 ' +
              (((n * 71) % 42) + 12)
            }
            opacity={0.12 + (n % 6) * 0.06}
          />
        ))}
        {Array.from({ length: 22 }, (_, i) => (
          <path
            key={i}
            opacity=".46"
            strokeWidth=".7"
            d={
              'M-5 ' +
              (592 + i * 4) +
              ' Q130 ' +
              (628 - i * 3) +
              ' 254 ' +
              (591 + i * 4) +
              'T566 ' +
              (587 - i * 2)
            }
          />
        ))}
        {[135, 389, 226].map((x, i) => (
          <g key={x}>
            {[0.3, 0.64, 1].map((k) => (
              <ellipse
                key={k}
                cx={x}
                cy={676 + i * 36}
                rx={(116 - i * 25) * k}
                ry={(17 - i * 3) * k}
                opacity=".74"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}

type Props = { work: Work; plan: Plan; n: number; photo?: string; jump?: (n: number) => void };
export default function Sheet({ work: w, plan, n, photo, jump }: Props) {
  const b = w.book!,
    page = plan.pages[n - 1],
    { kind, title, item, part } = page;
  const cover = kind === '封面',
    back = kind === '封底',
    plate = cover || back;
  const leafStyle = {
    '--sheet': light.paper,
    '--type': light.ink,
    '--tint': light.bamboo,
    '--warm': light.ochre,
    '--hair': light.line,
    '--verm': light['cinnabar-text'],
  } as CSSProperties;
  const small = item?.form === '念头' && part && part.rows.length < 7 && !item.vertical;
  const years = [...new Set(b.items.map((i) => i.date.slice(0, 4)).filter(Boolean))].sort();
  const folio = (text: string, page: number) => (
    <button className="sheet-index" onClick={() => jump?.(page)}>
      <span data-fit>{text}</span>
      <i />
      {number(page)}
    </button>
  );
  return (
    <article
      className={
        'sheet ' + (plate ? 'plate ' : '') + (small ? 'brief ' : '') + (n % 2 ? 'recto' : 'verso')
      }
      style={leafStyle}
      data-paper={b.paper}
      data-page={n}
      aria-label={'第 ' + n + ' 页 ' + title}
    >
      {plate &&
        (photo ? (
          <>
            <img className="cover-photo" src={photo} alt="" />
            <div className="veil" />
          </>
        ) : (
          b.rain && <Rain back={back} />
        ))}
      {cover ? (
        <>
          <div className="series" data-fit>
            {w.subtitle || '新可能　／　文集'}
          </div>
          <div className={b.vertical ? 'upright' : 'across'}>
            <strong data-fit>{w.title || '未命名文集'}</strong>
            <div data-fit>{w.author}</div>
            {w.stamp && <i data-fit>{w.stamp}</i>}
          </div>
          <div className="year">
            {years.length > 1 ? years[0] + '　/　' + years.at(-1) : years[0]}
          </div>
        </>
      ) : back ? (
        <div className="book-end">
          <span>坊</span>
          <div data-fit>{b.back}</div>
        </div>
      ) : (
        <>
          <div className="running" data-fit>
            {item
              ? part?.continued
                ? w.title
                : item.form + (small && item.source ? '　／　' + item.source : '')
              : kind === '目次'
                ? '小　辑'
                : kind === '文字来处'
                  ? '附　记'
                  : kind === '留白'
                    ? '编　次'
                    : '书　写'}
          </div>
          {kind !== '留白' && item?.form !== '留白' && (
            <div data-fit className={part?.continued ? 'continued' : 'sheet-title'}>
              {title}
            </div>
          )}
          {kind === '目次' && (
            <>
              <div className="sheet-toc">
                {page.list?.map((i) => (
                  <div key={i.id}>{folio(label(i), plan.starts.get(i.id)!)}</div>
                ))}
                {plan.creditPage > 0 && n === plan.lastToc && folio('文字来处', plan.creditPage)}
              </div>
              {page.note && (
                <div className="editor-note" data-fit>
                  <b>编者按</b>
                  {page.note}
                </div>
              )}
            </>
          )}
          {kind === '文字来处' && (
            <div className="source-list">
              {page.list?.map((i) => (
                <section key={i.id}>
                  <div data-fit>
                    {i.citation ? (
                      <a href={i.citation.url} target="_blank" rel="noopener noreferrer">
                        {label(i)}
                      </a>
                    ) : (
                      label(i)
                    )}
                  </div>
                  <div data-fit>
                    {[
                      i.author,
                      i.date,
                      i.source,
                      i.scope !== '整篇' ? i.scope : '',
                      i.edited ? '已编辑' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {i.citation && <div data-fit>{i.citation.url.split('://')[1]}</div>}
                </section>
              ))}
            </div>
          )}
          {kind === '留给你的一页' && (
            <>
              <div className="journal" data-fit>
                {b.prompt}
              </div>
              <div className="lines" />
            </>
          )}
          {item && part && (
            <div
              className={
                'book-text ' + (part.continued ? 'more ' : '') + (item.vertical ? 'columns' : '')
              }
              style={{ fontSize: part.font }}
            >
              {part.rows.map((line, j) => (
                <div
                  data-fit
                  className="print-line"
                  key={j}
                  style={{
                    [item.vertical ? 'width' : 'height']: line.advance,
                    lineHeight: line.advance + 'px',
                    paddingInlineStart: line.indent,
                  }}
                >
                  {item.vertical
                    ? line.text
                        .split(/(\d{2})/)
                        .map((v, k) => (k % 2 ? <span key={k}>{v}</span> : v))
                    : line.text}
                </div>
              ))}
            </div>
          )}
          {small && (
            <div className="ripple" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          )}
          <div className="binding-foot">
            <i>{number(n)}</i>
            <span data-fit>
              {item
                ? [item.author, item.date, item.edited ? '已编辑' : ''].filter(Boolean).join('　')
                : kind === '留白'
                  ? title
                  : ''}
            </span>
          </div>
        </>
      )}
    </article>
  );
}
