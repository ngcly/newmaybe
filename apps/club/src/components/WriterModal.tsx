import { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import type { Topic, Article, ManuscriptDraft } from '../types';
import { zenAudio } from '../lib/zenAudio';
import WriterHeader from './WriterHeader';
import WriterEditorPane from './WriterEditorPane';
import WriterPreview from './WriterPreview';
import WriterSettingsDrawer from './WriterSettingsDrawer';

interface WriterModalProps {
  initialDraft: ManuscriptDraft & { author: string };
  storageKey: string;
  getVersion: () => number;
  onSave: (draft: ManuscriptDraft) => Promise<void>;
  topics: Topic[];
  isOpen: boolean;
  onClose: () => void;
  onSubmitArticle: (
    newArticle: Omit<Article, 'id' | 'likes' | 'commentsCount' | 'summary'>,
  ) => Promise<void>;
}

const STORAGE_FONT_SIZE_KEY = 'newmaybe_club_writer_fontsize';

interface WriterDraft {
  title: string;
  author: string;
  authorSeal: string;
  topicId: string;
  seriesTitle: string;
  goldenQuote: string;
  content: string;
}

function storeBackup(key: string, version: number, draft: WriterDraft): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ version, draft }));
    return true;
  } catch {
    return false;
  }
}

export default function WriterModal({
  topics,
  isOpen,
  onClose,
  onSubmitArticle,
  initialDraft,
  storageKey,
  getVersion,
  onSave,
}: WriterModalProps) {
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [title, setTitle] = useState(() => initialDraft?.title || '');
  const author = initialDraft.author;
  const [authorSeal, setAuthorSeal] = useState(() => initialDraft?.authorSeal || '');
  const [topicId, setTopicId] = useState(
    () => initialDraft?.topicId || topics[0]?.id || 'deep-night',
  );
  const [seriesTitle, setSeriesTitle] = useState(() => initialDraft?.seriesTitle || '');
  const [goldenQuote, setGoldenQuote] = useState(() => initialDraft?.goldenQuote || '');
  const [content, setContent] = useState(() => initialDraft?.content || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // 禅意功能状态
  const [fontSize, setFontSize] = useState<number>(() => {
    if (typeof window === 'undefined') return 20;
    try {
      const saved = localStorage.getItem(STORAGE_FONT_SIZE_KEY);
      if (saved) return Number(saved);
    } catch {
      /* ignore */
    }
    return 20;
  });
  const [isRainActive, setIsRainActive] = useState(false);
  const [isWindActive, setIsWindActive] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState('云端文稿已载入');
  const [saveError, setSaveError] = useState('');
  const [backupFailed, setBackupFailed] = useState(false);
  const persistDraft = useCallback(
    (draft: WriterDraft) => storeBackup(storageKey, getVersion(), draft),
    [storageKey, getVersion],
  );

  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);

  // 挂载与卸载时清理白噪音
  useEffect(() => {
    return () => {
      zenAudio.stopAll();
    };
  }, []);

  // 动态保存字号偏好
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FONT_SIZE_KEY, String(fontSize));
    } catch {
      /* ignore */
    }
  }, [fontSize]);

  // 沉浸打字状态逻辑：输入时自动淡出周边界面，停笔 2.5 秒或晃动鼠标时优雅浮现
  const handleTypingActivity = useCallback(() => {
    setIsTyping(true);
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = setTimeout(() => {
      setIsTyping(false);
    }, 2500);
  }, []);

  // 监听鼠标移动，及时恢复界面元素显示
  useEffect(() => {
    const handleMouseMove = () => {
      setIsTyping(false);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const handleClose = useCallback(async () => {
    if (isSubmitting) return;
    zenAudio.stopAll();
    setIsRainActive(false);
    setIsWindActive(false);
    const backedUp = persistDraft({
      title,
      author,
      authorSeal,
      topicId,
      seriesTitle,
      goldenQuote,
      content,
    });
    setIsSubmitting(true);
    try {
      await onSave({ title, authorSeal, topicId, seriesTitle, goldenQuote, content });
      onClose();
    } catch (error) {
      setBackupFailed(!backedUp);
      setSaveError(error instanceof Error ? error.message : '云端保存失败');
    } finally {
      setIsSubmitting(false);
    }
  }, [
    onSave,
    persistDraft,
    isSubmitting,
    title,
    author,
    authorSeal,
    topicId,
    seriesTitle,
    goldenQuote,
    content,
    onClose,
  ]);

  // 键盘快捷键监听 (Esc 退出或关闭抽屉)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isDrawerOpen) {
          setIsDrawerOpen(false);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDrawerOpen, handleClose]);

  // Back up immediately; serialize cloud writes in the workspace to avoid stale versions.
  useEffect(() => {
    if (!isOpen || isSubmitting) return;
    const draft = { title, author, authorSeal, topicId, seriesTitle, goldenQuote, content };
    const backedUp = persistDraft(draft);
    let active = true;
    const timer = setTimeout(() => {
      setBackupFailed(!backedUp);
      setLastSavedTime('正在保存到云端…');
      void onSave(draft)
        .then(() => {
          if (active) {
            setLastSavedTime('已保存到云端');
            setSaveError('');
          }
        })
        .catch((error) => {
          if (active) {
            setLastSavedTime('云端保存失败');
            setSaveError(error instanceof Error ? error.message : '请稍后重试');
          }
        });
    }, 1500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    isOpen,
    isSubmitting,
    title,
    author,
    authorSeal,
    topicId,
    seriesTitle,
    goldenQuote,
    content,
    onSave,
    persistDraft,
  ]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const exportDraft = () => {
    const url = URL.createObjectURL(
      new Blob([`${title}\n\n${content}`], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title || '未题名文稿'}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!isOpen) return null;

  // 字数与阅读时长统计
  const cleanText = content.trim();
  const wordCount = cleanText ? cleanText.replace(/[\s\p{P}]/gu, '').length : 0;
  const readingTime = Math.max(1, Math.ceil(wordCount / 140));
  const chosenTopic = topics.find((t) => t.id === topicId) || topics[0];
  const effectiveSeal = authorSeal.trim() || (author.trim() ? author.trim().slice(0, 2) : '文友');

  const handleToggleRain = () => {
    const active = zenAudio.toggleRain();
    setIsRainActive(active);
  };

  const handleToggleWind = () => {
    const active = zenAudio.toggleWind();
    setIsWindActive(active);
  };

  const handleClearDraft = () => {
    if (window.confirm('确定要清空当前草稿内容吗？此操作不可逆。')) {
      setTitle('');
      setAuthorSeal('');
      setSeriesTitle('');
      setGoldenQuote('');
      setContent('');
      persistDraft({
        title: '',
        author,
        authorSeal: '',
        topicId,
        seriesTitle: '',
        goldenQuote: '',
        content: '',
      });
      setIsDrawerOpen(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      setActiveTab('edit');
      titleInputRef.current?.focus();
      setSubmitError('请先题写文章标题');
      return;
    }
    if (!content.trim()) {
      setActiveTab('edit');
      contentTextareaRef.current?.focus();
      setSubmitError('正文尚无落墨，请先安放您的文字');
      return;
    }
    if (isSubmitting) return;

    const today = new Date().toISOString().split('T')[0];
    setIsSubmitting(true);
    setSubmitError('');

    try {
      await onSubmitArticle({
        title: title.trim(),
        content: content.trim(),
        author: author.trim() || '文友',
        authorSeal: effectiveSeal,
        topicId: chosenTopic.id,
        topicName: chosenTopic.name,
        pubDate: today,
        readingTime,
        wordCount,
        isUserCreated: true,
        seriesTitle: seriesTitle.trim() || undefined,
        goldenQuote: goldenQuote.trim() || undefined,
        featured: false,
      });

      zenAudio.stopAll();
      try {
        localStorage.removeItem(storageKey);
      } catch {
        /* ignore */
      }
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : '投稿失败，请稍后重试');
      persistDraft({ title, author, authorSeal, topicId, seriesTitle, goldenQuote, content });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 打字沉浸时，顶部控制栏与底部状态栏徐徐隐退
  const shouldFadeChrome = isTyping && !isDrawerOpen && activeTab === 'edit';

  return (
    <fieldset
      disabled={isSubmitting}
      aria-label="写作室"
      className="m-0 border-0 p-0 min-w-0 fixed inset-0 z-50 bg-[var(--paper)] text-[var(--ink)] flex flex-col overflow-hidden select-text animate-fade-in"
    >
      <WriterHeader
        shouldFadeChrome={shouldFadeChrome}
        lastSavedTime={lastSavedTime}
        activeTab={activeTab}
        fontSize={fontSize}
        isRainActive={isRainActive}
        isWindActive={isWindActive}
        isDrawerOpen={isDrawerOpen}
        effectiveSeal={effectiveSeal}
        isSubmitting={isSubmitting}
        canSubmit={Boolean(title.trim() && content.trim())}
        onClose={handleClose}
        onSelectTab={setActiveTab}
        onFontSizeChange={setFontSize}
        onToggleRain={handleToggleRain}
        onToggleWind={handleToggleWind}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onSubmit={() => handleSubmit()}
      />

      {/* 错误提示横条 */}
      {(saveError || backupFailed) && (
        <div
          role="alert"
          className="px-4 py-3 text-sm border-b border-[var(--line)] bg-[var(--paper-deep)] flex flex-wrap gap-3"
        >
          <span>
            {backupFailed
              ? '浏览器无法保存本地备份，请在退出前导出当前文稿。'
              : `${saveError}。请导出备份后重新载入云端版本，避免覆盖其他设备的修改。`}
          </span>
          <button onClick={exportDraft} className="underline min-h-11">
            导出当前文稿
          </button>
          {!backupFailed && (
            <button onClick={onClose} className="underline min-h-11">
              保留本地备份并退出
            </button>
          )}
        </div>
      )}
      {submitError && (
        <div
          role="alert"
          className="shrink-0 flex items-center justify-between px-6 py-2 bg-[color-mix(in_srgb,var(--cinnabar)_10%,transparent)] border-b border-[var(--cinnabar)]/30 text-xs font-serif text-[var(--cinnabar)]"
        >
          <span>⚠️ {submitError}</span>
          <button
            type="button"
            onClick={() => setSubmitError('')}
            className="text-[var(--cinnabar)] hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 主体视区 */}
      <main className="flex-1 flex flex-col overflow-y-auto relative">
        {activeTab === 'edit' ? (
          <WriterEditorPane
            chosenTopic={chosenTopic}
            seriesTitle={seriesTitle}
            author={author}
            effectiveSeal={effectiveSeal}
            title={title}
            goldenQuote={goldenQuote}
            content={content}
            fontSize={fontSize}
            titleInputRef={titleInputRef}
            contentTextareaRef={contentTextareaRef}
            onOpenDrawer={() => setIsDrawerOpen(true)}
            onTitleChange={setTitle}
            onContentChange={setContent}
            onTypingActivity={handleTypingActivity}
          />
        ) : (
          <WriterPreview
            chosenTopic={chosenTopic}
            seriesTitle={seriesTitle}
            title={title}
            author={author}
            effectiveSeal={effectiveSeal}
            readingTime={readingTime}
            wordCount={wordCount}
            goldenQuote={goldenQuote}
            content={content}
            fontSize={fontSize}
          />
        )}
      </main>

      {/* 底部禅意状态栏 */}
      <footer
        className={`shrink-0 px-6 sm:px-12 py-3 border-t border-[var(--line)] bg-[var(--paper)]/90 backdrop-blur-md flex flex-wrap gap-x-4 gap-y-1 items-center justify-between text-xs font-serif text-[var(--ink-faint)] transition-opacity duration-700 ease-in-out ${
          shouldFadeChrome ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
      >
        <div className="flex items-center gap-4">
          <span className="text-[var(--ink-soft)] font-medium">字数：{wordCount}</span>
          <span>·</span>
          <span>预计 {readingTime} 分钟慢读</span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">空行即自动分段</span>
        </div>

        <div className="hidden md:flex items-center gap-2 italic text-[var(--ink-faint)]">
          <span>提笔沉思，字落心安</span>
        </div>

        <div className="flex items-center gap-3">
          <span>{lastSavedTime}</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 inline-block animate-pulse" />
        </div>
      </footer>

      {isDrawerOpen && (
        <WriterSettingsDrawer
          topics={topics}
          topicId={topicId}
          seriesTitle={seriesTitle}
          author={author}
          authorSeal={authorSeal}
          effectiveSeal={effectiveSeal}
          goldenQuote={goldenQuote}
          onSelectTopic={setTopicId}
          onSeriesTitleChange={setSeriesTitle}
          onAuthorSealChange={setAuthorSeal}
          onGoldenQuoteChange={setGoldenQuote}
          onClearDraft={handleClearDraft}
          onClose={() => setIsDrawerOpen(false)}
        />
      )}
    </fieldset>
  );
}
