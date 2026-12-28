import { BookOpen, Check, RotateCcw, Sparkles, X } from 'lucide-react';
import type { Topic } from '../types';

interface WriterSettingsDrawerProps {
  topics: Topic[];
  topicId: string;
  seriesTitle: string;
  author: string;
  authorSeal: string;
  effectiveSeal: string;
  goldenQuote: string;
  onSelectTopic: (topicId: string) => void;
  onSeriesTitleChange: (value: string) => void;
  onAuthorSealChange: (value: string) => void;
  onGoldenQuoteChange: (value: string) => void;
  onClearDraft: () => void;
  onClose: () => void;
}

export default function WriterSettingsDrawer({
  topics,
  topicId,
  seriesTitle,
  author,
  authorSeal,
  effectiveSeal,
  goldenQuote,
  onSelectTopic,
  onSeriesTitleChange,
  onAuthorSealChange,
  onGoldenQuoteChange,
  onClearDraft,
  onClose,
}: WriterSettingsDrawerProps) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-fade-in">
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-md bg-[var(--paper)] border-l border-[var(--line)] shadow-2xl h-full flex flex-col z-10 animate-slide-in-right overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 p-5 border-b border-[var(--line)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--ochre)]" />
            <h3 className="font-serif font-semibold text-base text-[var(--ink)]">文卷与印跋设置</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[var(--ink-faint)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 space-y-6">
          <div>
            <label className="block text-xs font-serif font-medium text-[var(--ink)] mb-2">
              投稿专题分类 <span className="text-[var(--cinnabar)]">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {topics.map((t) => {
                const isSelected = t.id === topicId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTopic(t.id)}
                    className={`p-2.5 rounded border text-left flex items-start gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[color-mix(in_srgb,var(--ochre)_10%,transparent)] border-[var(--ochre)] text-[var(--ochre)] shadow-2xs font-medium'
                        : 'border-[var(--line)] hover:border-[var(--ochre)]/50 text-[var(--ink-soft)] bg-[var(--paper-deep)]/40'
                    }`}
                  >
                    <span className="text-base">{t.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-serif truncate">{t.name}</div>
                      <div className="text-[10px] text-[var(--ink-faint)] truncate">{t.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-serif font-medium text-[var(--ink)] mb-1.5 flex items-center gap-1">
              <span>收录文集 / 专栏连载</span>
              <span className="text-[10px] text-[var(--ink-faint)]">（选填）</span>
            </label>
            <input
              type="text"
              value={seriesTitle}
              onChange={(e) => onSeriesTitleChange(e.target.value)}
              placeholder="如：林下夜语、旧书微光..."
              className="w-full px-3 py-2 text-xs font-serif bg-[var(--paper-deep)] border border-[var(--line)] rounded text-[var(--ink)] focus:border-[var(--ochre)] focus:outline-none transition-colors"
            />
            <p className="text-[11px] font-serif text-[var(--ink-faint)] mt-1">
              填写后将在文集连载流中成卷聚合展示。
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-serif font-medium text-[var(--ink)] mb-1.5">
                笔名署名
              </label>
              <input
                type="text"
                value={author}
                readOnly
                aria-label="笔名（在我的文稿中修改）"
                placeholder="默认：文友"
                className="w-full px-3 py-2 text-xs font-serif bg-[var(--paper-deep)] border border-[var(--line)] rounded text-[var(--ink)] focus:border-[var(--ochre)] focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-serif font-medium text-[var(--ink)] mb-1.5">
                朱砂印章 (两字)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={2}
                  value={authorSeal}
                  onChange={(e) => onAuthorSealChange(e.target.value)}
                  placeholder="默认取前两字"
                  className="w-full px-3 py-2 text-xs font-serif bg-[var(--paper-deep)] border border-[var(--line)] rounded text-[var(--ink)] focus:border-[var(--ochre)] focus:outline-none transition-colors"
                />
                <div
                  className="w-8 h-8 rounded border border-[var(--cinnabar)] flex items-center justify-center text-[10px] font-serif text-[var(--cinnabar)] shrink-0 shadow-2xs bg-[color-mix(in_srgb,var(--cinnabar)_5%,transparent)] select-none"
                  title="印章落款效果预览"
                >
                  {effectiveSeal}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-serif font-medium text-[var(--ink)] mb-1.5 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[var(--ochre)]" />
              <span>核心金句 / 题跋引言</span>
              <span className="text-[10px] text-[var(--ink-faint)]">（选填）</span>
            </label>
            <textarea
              rows={2}
              value={goldenQuote}
              onChange={(e) => onGoldenQuoteChange(e.target.value)}
              placeholder="提炼一句触动人心的金句，将用于读者便签与卡片摘录展示..."
              className="w-full px-3 py-2 text-xs font-serif italic bg-[var(--paper-deep)] border border-[var(--line)] rounded text-[var(--ink)] focus:border-[var(--ochre)] focus:outline-none transition-colors resize-none"
            />
          </div>

          <div className="pt-4 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={onClearDraft}
              className="flex items-center gap-1.5 text-xs font-serif text-[var(--ink-faint)] hover:text-[var(--cinnabar)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>清空当前草稿并重置</span>
            </button>
          </div>
        </div>

        <div className="shrink-0 p-4 border-t border-[var(--line)] bg-[var(--paper)]">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-serif font-medium text-[var(--paper)] bg-[var(--ochre)] hover:bg-[var(--ochre-deep)] rounded transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
          >
            <Check className="w-4 h-4" />
            <span>确认文卷设置</span>
          </button>
        </div>
      </div>
    </div>
  );
}
