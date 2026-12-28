import type { Topic } from '../types';

interface WriterPreviewProps {
  chosenTopic: Topic;
  seriesTitle: string;
  title: string;
  author: string;
  effectiveSeal: string;
  readingTime: number;
  wordCount: number;
  goldenQuote: string;
  content: string;
  fontSize: number;
}

export default function WriterPreview({
  chosenTopic,
  seriesTitle,
  title,
  author,
  effectiveSeal,
  readingTime,
  wordCount,
  goldenQuote,
  content,
  fontSize,
}: WriterPreviewProps) {
  return (
    <div className="flex-1 max-w-2xl w-full mx-auto px-6 sm:px-10 py-10 sm:py-16">
      <div className="flex items-center gap-2 text-xs font-serif text-[var(--ochre)] mb-4">
        <span>
          {chosenTopic.icon} {chosenTopic.name}
        </span>
        {seriesTitle && <span className="text-[var(--bamboo)]">· 专栏连载《{seriesTitle}》</span>}
      </div>

      <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[var(--ink)] leading-snug mb-5">
        {title || '（文章标题预览）'}
      </h1>

      <div className="flex items-center gap-3 text-xs font-serif text-[var(--ink-faint)] pb-5 border-b border-[var(--line)] mb-6">
        <span className="text-[var(--ink)]">{author || '文友'}</span>
        <span className="px-1.5 py-0.2 rounded border border-[var(--cinnabar)] text-[var(--cinnabar)] text-[10px]">
          {effectiveSeal}
        </span>
        <span>·</span>
        <span>约 {readingTime} 分钟慢读</span>
        <span>·</span>
        <span>{wordCount} 字</span>
      </div>

      {goldenQuote && (
        <div className="p-4 rounded border-l-2 border-[var(--ochre)] bg-[color-mix(in_srgb,var(--ochre)_8%,transparent)] text-sm font-serif italic text-[var(--ink)] mb-8 leading-relaxed">
          “{goldenQuote}”
        </div>
      )}

      <div
        className="font-serif text-[var(--ink-soft)] space-y-6 text-justify"
        style={{ fontSize: `${fontSize}px`, lineHeight: 2.1 }}
      >
        {content ? (
          content
            .split('\n\n')
            .filter((p) => p.trim())
            .map((para, i) => (
              <p key={i} className="indent-8 tracking-wide">
                {para}
              </p>
            ))
        ) : (
          <p className="text-[var(--ink-faint)] italic indent-0">
            正文尚无落墨，请切换至“撰写”页面开始落笔...
          </p>
        )}
      </div>

      <div className="mt-16 pt-8 border-t border-dashed border-[var(--line)] text-center text-xs font-serif text-[var(--ink-faint)]">
        — 文友雅集 · 慢节奏阅读排版预览 —
      </div>
    </div>
  );
}
