import { aiDraftUrl } from '@newmaybe/content/utils';
import type { RefObject } from 'react';
import type { Topic } from '../types';

interface WriterEditorPaneProps {
  chosenTopic: Topic;
  seriesTitle: string;
  author: string;
  effectiveSeal: string;
  title: string;
  goldenQuote: string;
  content: string;
  fontSize: number;
  titleInputRef: RefObject<HTMLInputElement | null>;
  contentTextareaRef: RefObject<HTMLTextAreaElement | null>;
  onOpenDrawer: () => void;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onTypingActivity: () => void;
}

export default function WriterEditorPane({
  chosenTopic,
  seriesTitle,
  author,
  effectiveSeal,
  title,
  goldenQuote,
  content,
  fontSize,
  titleInputRef,
  contentTextareaRef,
  onOpenDrawer,
  onTitleChange,
  onContentChange,
  onTypingActivity,
}: WriterEditorPaneProps) {
  return (
    <div className="flex-1 flex flex-col justify-start max-w-3xl w-full mx-auto px-6 sm:px-12 py-8 sm:py-12">
      <div className="flex flex-wrap items-center gap-2 mb-4 text-xs font-serif text-[var(--ink-faint)] select-none">
        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[var(--paper-deep)] text-[var(--ochre)] transition-colors cursor-pointer"
          title="更换专题"
        >
          <span>{chosenTopic.icon}</span>
          <span>{chosenTopic.name}</span>
        </button>
        {seriesTitle && (
          <>
            <span>·</span>
            <button
              type="button"
              onClick={onOpenDrawer}
              className="hover:underline text-[var(--ink-soft)] cursor-pointer"
            >
              《{seriesTitle}》
            </button>
          </>
        )}
        <span>·</span>
        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
        >
          <span>{author || '文友'}</span>
          <span className="px-1 py-0.2 rounded border border-[var(--cinnabar)] text-[var(--cinnabar)] text-[9px]">
            {effectiveSeal}
          </span>
        </button>
        <span className="ml-auto text-[11px] text-[var(--ink-faint)] italic hidden sm:inline">
          慢笔深思，安放此刻呼吸
        </span>
      </div>

      <input
        ref={titleInputRef}
        aria-label="文章标题"
        type="text"
        value={title}
        onChange={(e) => {
          onTitleChange(e.target.value);
          onTypingActivity();
        }}
        onFocus={onTypingActivity}
        placeholder="在此处题写文章标题..."
        className="w-full text-2xl sm:text-3xl lg:text-4xl font-serif font-bold text-[var(--ink)] placeholder:text-[var(--ink-faint)]/40 bg-transparent border-none outline-none pb-4 border-b border-transparent focus:border-[var(--line)]/50 transition-colors tracking-wide"
      />

      {goldenQuote && (
        <div
          onClick={onOpenDrawer}
          className="mt-4 p-3 rounded-xs border-l-2 border-[var(--ochre)] bg-[color-mix(in_srgb,var(--ochre)_6%,transparent)] text-xs font-serif italic text-[var(--ink-soft)] cursor-pointer group"
          title="点击编辑题跋金句"
        >
          <span className="text-[var(--ochre)] font-normal mr-1">“题跋金句”</span>
          {goldenQuote}
        </div>
      )}

      <div className="flex-1 flex flex-col mt-6">
        <textarea
          ref={contentTextareaRef}
          aria-label="文章正文"
          value={content}
          onChange={(e) => {
            onContentChange(e.target.value);
            onTypingActivity();
          }}
          onFocus={onTypingActivity}
          style={{ fontSize: `${fontSize}px`, lineHeight: 2.05 }}
          placeholder="在此落墨起笔... 输入时所有工具条将徐徐隐去，停止输入或晃动鼠标即可再次唤醒。两行回车即为分段。"
          className="w-full flex-1 min-h-[460px] bg-transparent border-none outline-none resize-none font-serif text-[var(--ink)] placeholder:text-[var(--ink-faint)]/40 text-justify tracking-wide transition-all"
        />
        {content.trim() && (
          <a
            className="self-end text-xs text-[var(--ochre)] hover:underline"
            target="_blank"
            rel="noreferrer"
            href={aiDraftUrl(content)}
          >
            带正文到 AI 园丁改稿 ↗
          </a>
        )}
      </div>
    </div>
  );
}
