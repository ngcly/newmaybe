import type { Citation } from '@newmaybe/content/citation';
export default function CitationLine({ citation: c }: { citation: Citation }) {
  const source = c.source === '《' + c.title + '》' ? '' : c.source;
  return (
    <aside
      className="mb-6 pb-4 flex flex-wrap gap-x-3 items-baseline border-b border-[var(--line)] text-sm leading-loose text-[var(--ink-soft)]"
      aria-label="引文来源"
    >
      <p className="break-all">
        引文来源{'\u3000'}
        {c.title} · {[c.author, source].filter(Boolean).join(' ')} · {c.date}
      </p>
      <a
        className="text-[var(--ochre-deep)] underline"
        href={c.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        读原文 ↗
      </a>
    </aside>
  );
}
