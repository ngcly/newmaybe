import { useState, useEffect, useRef } from 'react';
import type { DailyPoem, Prompt } from '../types';
import type { Workspace } from '../lib/workspace';
import { copyText } from '../lib/files';
import { AI_STORAGE_KEYS, sendAIChat } from '@newmaybe/ai-client';

interface InspirationEngineProps {
  studio: Workspace;
  resolveSubdomain: (url: string) => string;
}

const CATEGORIES = ['随笔', '诗歌', '散文', '观察', '念头', '记忆'] as const;

export default function InspirationEngine({ studio: s, resolveSubdomain }: InspirationEngineProps) {
  const [dailyPoem, setDailyPoem] = useState<DailyPoem | null>(null);
  const [poemError, setPoemError] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<Prompt | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('随笔');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Only public poems, never scripts running with the privileges of the private library.
  useEffect(() => {
    const controller = new AbortController();
    fetch(resolveSubdomain('https://newmaybe.com/all-content.json'), {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
      .then((r) => r.json())
      .then((rows) => {
        const poems = rows.filter(
          (r: { type: string; category: string }) => r.type === 'posts' && r.category === '诗歌',
        );
        const p = poems[Math.floor(Date.now() / 86400000) % poems.length];
        if (!controller.signal.aborted)
          setDailyPoem({
            content: p.content.trim().split(/\n/).slice(0, 3).join('\n'),
            author: 'newmaybe',
            origin: String(p.title),
          });
      })
      .catch(() => {
        if (!controller.signal.aborted) setPoemError(true);
      });
    return () => controller.abort();
  }, [resolveSubdomain]);

  const handleGeneratePrompt = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAiLoading(true);
    setAiPrompt(null);
    setAiError(false);
    try {
      const provider = localStorage.getItem(AI_STORAGE_KEYS.provider) || 'free';
      const apiKey = (localStorage.getItem(AI_STORAGE_KEYS.apiKey) || '').trim();
      const model = (localStorage.getItem(AI_STORAGE_KEYS.model) || '').trim();
      const baseUrl = (localStorage.getItem(AI_STORAGE_KEYS.customBaseUrl) || '').trim();
      const endpoint = resolveSubdomain('https://ai.newmaybe.com') + '/api/chat';
      const text = await sendAIChat({
        provider,
        apiKey,
        model,
        baseUrl,
        freeEndpoint: endpoint,
        mode: 'studio_prompt',
        signal: controller.signal,
        messages: [
          {
            role: 'system',
            content:
              '你是一位中文文学写作教练，擅长随笔、诗歌、散文创作。请根据用户指定的写作分类，生成一条具体、有画面感的写作命题。只返回命题本身，50-80字，不加任何前缀或解释，以句号结尾。',
          },
          { role: 'user', content: `请为"${selectedCategory}"分类生成一条写作命题。` },
        ],
      });
      if (controller.signal.aborted) return;
      if (text.trim()) {
        setAiPrompt({ category: selectedCategory, text: text.trim() });
      } else throw new Error('Empty AI response');
    } catch {
      if (controller.signal.aborted) return;
      setAiError(true);
      setAiPrompt({
        category: selectedCategory,
        text: '在一个没有手机信号的山中小屋里，用一封信记录下这24小时内所有细微的感受与念头。',
      });
    } finally {
      if (!controller.signal.aborted) setAiLoading(false);
    }
  };

  function startPrompt(save: boolean) {
    if (!aiPrompt) return;
    s.start('manuscript', {
      prompt: aiPrompt.text,
      title: save ? aiPrompt.category + '命题' : '',
      genre: aiPrompt.category === '诗歌' ? '诗歌' : '散文',
    });
    if (save) void s.keep();
  }
  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-8 py-4">
      <div>
        <h2 className="text-2xl font-medium text-[var(--ink)]">文学写作灵感启发</h2>
        <p className="text-sm text-[var(--ink-soft)] mt-1">
          今日诗词为你铺垫情绪，AI 为你生成专属写作命题，一键直达禅意写作空间。
        </p>
      </div>

      {/* Daily Poem */}
      <div className="bg-[var(--paper-deep)] border border-[var(--line)] rounded-lg px-8 py-6 shadow-sm">
        <span className="text-xs font-semibold tracking-wider text-[var(--ochre)]">今日诗词</span>
        {dailyPoem ? (
          <div className="mt-4">
            <p className="font-serif text-xl whitespace-pre-line leading-loose text-[var(--ink)] tracking-wider">
              {dailyPoem.content}
            </p>
            <p className="text-xs text-[var(--ink-faint)] mt-3">
              {dailyPoem.author} · 《{dailyPoem.origin}》
            </p>
          </div>
        ) : poemError ? (
          <p className="font-serif text-base text-[var(--ink-faint)] mt-4">
            今日诗词暂时不可用，请稍后再来。
          </p>
        ) : (
          <p className="font-serif text-base text-[var(--ink-faint)] mt-4 animate-pulse">
            正在拾取今日诗意…
          </p>
        )}
      </div>

      {/* AI Prompt */}
      <div className="bg-[var(--paper-deep)] border border-[var(--line)] rounded-lg p-8 md:p-10 flex flex-col gap-6 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded text-sm transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--ochre)] text-[var(--paper)] font-medium'
                  : 'bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-soft)] hover:border-[var(--ochre)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="min-h-[120px] flex items-center">
          {aiLoading ? (
            <p className="font-serif text-lg text-[var(--ink-faint)] animate-pulse">
              AI 正在生成命题…
            </p>
          ) : aiPrompt ? (
            <div>
              <p className="font-serif text-2xl leading-relaxed text-[var(--ink)] text-justify">
                &ldquo;{aiPrompt.text}&rdquo;
              </p>
              <span className="inline-block mt-3 text-xs text-[var(--ink-faint)] border border-[var(--line)] px-2 py-0.5 rounded">
                {aiPrompt.category} · {aiError ? '备用命题' : '由 AI 生成'}
              </span>
            </div>
          ) : (
            <p className="font-serif text-base text-[var(--ink-faint)]">
              选择分类后点击「生成命题」，AI 将为你定制一条写作任务。
            </p>
          )}
        </div>

        {aiError && (
          <p role="alert" className="text-sm text-[var(--ochre)]">
            AI 暂不可用，以下提供一条备用命题；你可以稍后重试。
          </p>
        )}

        <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-[var(--line)]">
          <button
            onClick={handleGeneratePrompt}
            disabled={aiLoading}
            className="bg-[var(--ochre)] hover:bg-[var(--ochre-deep)] disabled:opacity-50 text-[var(--paper)] px-5 py-2.5 rounded text-sm transition-all cursor-pointer font-medium hover:scale-[1.02] active:scale-[0.98]"
          >
            {aiLoading ? '生成中…' : '生成命题'}
          </button>
          {aiPrompt && (
            <div className="actions">
              <button onClick={() => startPrompt(false)}>据此开篇</button>
              <button onClick={() => startPrompt(true)}>保存题目</button>
              <button onClick={async () => s.message(await copyText(aiPrompt.text))}>
                复制命题
              </button>
              <a
                href={
                  resolveSubdomain('https://lab.newmaybe.com/zen-writer/') +
                  '#' +
                  new URLSearchParams({ prompt: aiPrompt.text })
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                前往禅意写作空间 ↗
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
