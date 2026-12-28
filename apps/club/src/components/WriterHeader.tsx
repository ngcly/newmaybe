import { ArrowLeft, BookOpen, CloudRain, Eye, PenTool, Send, Sliders, Wind } from 'lucide-react';

interface WriterHeaderProps {
  shouldFadeChrome: boolean;
  lastSavedTime: string;
  activeTab: 'edit' | 'preview';
  fontSize: number;
  isRainActive: boolean;
  isWindActive: boolean;
  isDrawerOpen: boolean;
  effectiveSeal: string;
  isSubmitting: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onSelectTab: (tab: 'edit' | 'preview') => void;
  onFontSizeChange: (size: number) => void;
  onToggleRain: () => void;
  onToggleWind: () => void;
  onOpenDrawer: () => void;
  onSubmit: () => void;
}

export default function WriterHeader({
  shouldFadeChrome,
  lastSavedTime,
  activeTab,
  fontSize,
  isRainActive,
  isWindActive,
  isDrawerOpen,
  effectiveSeal,
  isSubmitting,
  canSubmit,
  onClose,
  onSelectTab,
  onFontSizeChange,
  onToggleRain,
  onToggleWind,
  onOpenDrawer,
  onSubmit,
}: WriterHeaderProps) {
  return (
    <header
      className={`shrink-0 z-30 px-4 sm:px-8 py-3 border-b border-[var(--line)] bg-[var(--paper)]/90 backdrop-blur-md flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-2 transition-opacity duration-700 ease-in-out ${
        shouldFadeChrome ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
    >
      <div className="flex flex-1 items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-serif text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--paper-deep)] transition-colors cursor-pointer"
          title="存为草稿并返回"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">暂存退出</span>
        </button>

        <div className="h-4 w-[1px] bg-[var(--line)] hidden sm:block" />

        <div className="flex items-center gap-2 truncate">
          <span className="font-serif font-medium text-sm text-[var(--ink)] tracking-wide truncate">
            文友雅集 · 禅意写作室
          </span>
          {lastSavedTime && (
            <span className="hidden md:inline-block text-[11px] font-serif text-[var(--ink-faint)]">
              · {lastSavedTime}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center border border-[var(--line)] rounded-sm p-0.5 bg-[var(--paper-deep)] text-xs font-serif shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('edit')}
          className={`flex items-center gap-1 px-3 py-1 rounded-xs transition-all cursor-pointer ${
            activeTab === 'edit'
              ? 'bg-[var(--paper)] text-[var(--ochre)] font-semibold shadow-2xs'
              : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
          }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          <span>撰写</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('preview')}
          className={`flex items-center gap-1 px-3 py-1 rounded-xs transition-all cursor-pointer ${
            activeTab === 'preview'
              ? 'bg-[var(--paper)] text-[var(--ochre)] font-semibold shadow-2xs'
              : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>排版预览</span>
        </button>
      </div>

      <div className="flex w-full lg:w-auto items-center justify-between lg:justify-start gap-2 sm:gap-3 shrink-0">
        {activeTab === 'edit' && (
          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded border border-[var(--line)]/60 bg-[var(--paper-deep)]/60 text-xs font-serif text-[var(--ink-soft)]">
            <Sliders className="w-3 h-3 text-[var(--ink-faint)]" />
            <span>字号</span>
            <input
              type="range"
              min={16}
              max={28}
              value={fontSize}
              onChange={(e) => onFontSizeChange(Number(e.target.value))}
              className="w-16 h-1 accent-[var(--ochre)] cursor-pointer"
              title={`当前字号: ${fontSize}px`}
              aria-label="调节正文字号"
            />
            <span className="text-[10px] w-6 font-mono text-[var(--ink-faint)]">{fontSize}</span>
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleRain}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-serif rounded transition-all cursor-pointer border ${
              isRainActive
                ? 'bg-[var(--ochre)] text-[var(--paper)] border-[var(--ochre)] font-medium shadow-2xs'
                : 'text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--ochre)] hover:text-[var(--ochre)] bg-[var(--paper)]'
            }`}
            title="切换实时雨声白噪音（Web Audio 原生合成）"
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">雨声</span>
          </button>
          <button
            type="button"
            onClick={onToggleWind}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-serif rounded transition-all cursor-pointer border ${
              isWindActive
                ? 'bg-[var(--ochre)] text-[var(--paper)] border-[var(--ochre)] font-medium shadow-2xs'
                : 'text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--ochre)] hover:text-[var(--ochre)] bg-[var(--paper)]'
            }`}
            title="切换清凉微风白噪音（Web Audio 原生合成）"
          >
            <Wind className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">微风</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenDrawer}
          className={`flex items-center gap-1.5 px-3 py-1 text-xs font-serif rounded border transition-colors cursor-pointer ${
            isDrawerOpen
              ? 'bg-[var(--paper-deep)] border-[var(--ochre)] text-[var(--ochre)]'
              : 'border-[var(--line)] text-[var(--ink-soft)] hover:border-[var(--ochre)] hover:text-[var(--ink)] bg-[var(--paper)]'
          }`}
          title="配置投稿专题、专栏连载、笔名印章与题跋金句"
        >
          <BookOpen className="w-3.5 h-3.5 text-[var(--ochre)]" />
          <span className="hidden sm:inline">文卷印跋</span>
          <span className="px-1 py-0.2 rounded border border-[var(--cinnabar)] text-[var(--cinnabar)] text-[9px] font-serif leading-none">
            {effectiveSeal}
          </span>
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting || !canSubmit}
          className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-serif font-medium text-[var(--paper)] bg-[var(--ochre)] hover:bg-[var(--ochre-deep)] rounded transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs active:scale-95"
          title="提交审核"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isSubmitting ? '处理中…' : '提交审核'}</span>
        </button>
      </div>
    </header>
  );
}
