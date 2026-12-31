import { generate } from '../lib/generate';
import type { ReserveTurn } from '../hooks/useFreeTurns';
import { useState, useRef } from 'react';
import { useRequestSession } from '../hooks/useRequestSession';
import { type ProviderType } from '../types';
import { localIsoDate } from '@newmaybe/content/authoring';

interface CapturePadProps {
  provider: ProviderType;
  model: string;
  apiKey: string;
  customBaseUrl: string;
  onUse: (text: string) => void;
  reserveFreeTurn: ReserveTurn;
}

const CAPTURE_DRAFT_KEY = 'newmaybe_ai_capture_draft';
interface CaptureDraft {
  input: string;
  output: string;
}

function loadCaptureDraft(): CaptureDraft {
  try {
    const saved = JSON.parse(localStorage.getItem(CAPTURE_DRAFT_KEY) || 'null');
    if (saved && typeof saved.input === 'string' && typeof saved.output === 'string') return saved;
  } catch {
    /* Start a fresh draft when storage is unavailable. */
  }
  return { input: '', output: '' };
}

export default function CapturePad({
  provider,
  model,
  apiKey,
  customBaseUrl,
  onUse,
  reserveFreeTurn,
}: CapturePadProps) {
  const [draft, setDraft] = useState(loadCaptureDraft);
  const draftRef = useRef(draft);
  const { input, output } = draft;
  const [storageError, setStorageError] = useState('');
  const { begin } = useRequestSession();
  const updateDraft = (patch: Partial<CaptureDraft>) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    try {
      localStorage.setItem(CAPTURE_DRAFT_KEY, JSON.stringify(next));
      setStorageError('');
    } catch {
      setStorageError('暂存失败，请复制或下载内容后再关闭页面。');
    }
  };
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);

  const handleGenerate = async () => {
    if (!input.trim()) return;
    const requestSession = begin();
    if (!requestSession) return;
    setIsLoading(true);
    setError(null);

    const todayStr = localIsoDate();

    const systemPrompt = `你是一个数字花园格式化助手。你的任务是将用户输入的杂乱、非结构化想法，整理成符合 Astro 静态网站内容格式的 Markdown 文件。
你的输出必须包含完整的 YAML Frontmatter。
Frontmatter 字段要求：
- title: 提炼一个合适的标题（5-20字，不包含书名号或句号）
- pubDate: 今天的日期，必须是 "${todayStr}"
- stage: 评估其内容成熟度，取值范围：'sprout'（刚记录的碎碎念灵感）、'bud'（有一定条理和论述的草稿）或 'evergreen'（常青知识点）。大部分碎片输入应默认为 'sprout'。
- tags: 提取 1-3 个中文标签。
- category: 分类，取值：'随笔' | '观察' | '念头' | '诗歌'。碎片输入默认为 '念头'。
- draft: true
- connections: []

输出格式严格遵循以下示例，不要输出 markdown 的 \`\`\` 包裹标记，也不要进行任何前言后语解释：
---
title: 示例标题
pubDate: ${todayStr}
stage: sprout
tags:
  - 标签一
category: 念头
draft: true
connections: []
---
正文内容...`;

    try {
      const promptHistory = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `请将以下想法格式化为 Markdown 笔记：\n\n${input}` },
      ];

      const cleaned = await generate(
        {
          provider,
          apiKey,
          model,
          baseUrl: customBaseUrl,
          mode: 'capture_md',
          stream: false,
          signal: requestSession.signal,
          messages: promptHistory,
        },
        reserveFreeTurn,
        (value) =>
          value
            .trim()
            .replace(/^`{3}(?:markdown|md)?\s*/i, '')
            .replace(/`{3}$/, ''),
      );
      if (!requestSession.isCurrent()) return;
      updateDraft({ output: cleaned });
    } catch (err: unknown) {
      if (!requestSession.isCurrent()) return;
      const errMsg = err instanceof Error ? err.message : String(err);
      setError(errMsg);
    } finally {
      if (requestSession.finish()) setIsLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard
      .writeText(output)
      .then(() => {
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
      })
      .catch(() => setError('请手动选择文字并复制。'));
  };

  const handleDownload = () => {
    // extract slug from title or just use a timestamp
    const titleMatch = output.match(/title:\s*(.*)/);
    const title = titleMatch ? titleMatch[1].trim().replace(/['"]/g, '') : 'new-fragment';

    // convert title to a safe file slug
    const safeSlug =
      title
        .toLowerCase()
        .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'note';

    const blob = new Blob([output], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${safeSlug}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <p>随手记录，暂存在此浏览器。可以带到对话，或整理成 Markdown 文件。</p>
      <button className="text-action" disabled={!input.trim()} onClick={() => onUse(input)}>
        带到对话
      </button>

      {storageError && (
        <p role="alert" className="text-xs text-[var(--cinnabar)]">
          {storageError}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Input box */}
        <div className="flex flex-col space-y-4">
          <label className="text-xs font-semibold text-[var(--ink-soft)]">1. 录入灵感碎语</label>
          <textarea
            value={input}
            onChange={(e) => updateDraft({ input: e.target.value })}
            placeholder="在这里输入、粘贴您的瞬间想法或非结构化草稿，例如：\n'今天散步发现雨后的桂花落了一地，有种寂静之美。突然想到，表达往往也是这样，在繁盛之后留下的空白反而是最有诗意的。'"
            className="flex-grow min-h-[300px] p-4 border border-[var(--line)] bg-[var(--paper)] rounded text-[var(--ink)] font-serif text-sm focus:border-[var(--ochre)] outline-none resize-none leading-relaxed"
          />
          <button
            onClick={handleGenerate}
            disabled={isLoading || !input.trim()}
            className="w-full bg-[var(--ochre)] hover:bg-[var(--ochre-deep)] text-[var(--paper)] p-3 rounded font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? '解析并生成中...' : '格式化为 Markdown 笔记'}
          </button>
        </div>

        {/* Output box */}
        <div className="flex flex-col space-y-4">
          <div className="flex justify-between items-center">
            <label className="text-xs font-semibold text-[var(--ink-soft)]">
              2. 格式化输出（Markdown）
            </label>
            {output && (
              <div className="flex gap-2">
                <button
                  onClick={handleCopy}
                  className="px-2 py-1 text-xs rounded border border-[var(--line)] bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--ochre)] cursor-pointer transition-colors"
                >
                  {copySuccess ? '已复制' : '复制'}
                </button>
                <button
                  onClick={handleDownload}
                  className="px-2 py-1 text-xs rounded border border-[var(--line)] bg-[var(--paper)] text-[var(--ink-soft)] hover:text-[var(--ochre)] cursor-pointer transition-colors"
                >
                  下载 .md
                </button>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs text-[var(--cinnabar-text)]">
              {error} {output && '已保留上一次的笔记。'}
            </p>
          )}
          <div className="flex-grow min-h-[300px] border border-[var(--line)] bg-[var(--paper-deep)] rounded p-4 overflow-y-auto select-text relative">
            {isLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center space-y-2 text-[var(--ink-soft)]">
                <span className="w-6 h-6 border-2 border-[var(--ochre)] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">AI 正在提炼语义，构建 YAML Frontmatter...</span>
              </div>
            ) : output ? (
              <pre className="text-xs font-mono text-[var(--ink)] leading-relaxed whitespace-pre-wrap select-all selection:bg-[var(--ochre)] selection:text-[var(--paper)]">
                {output}
              </pre>
            ) : (
              <p className="text-xs text-[var(--ink-faint)] font-serif py-12 text-center">
                整理好的笔记可以复制或下载。
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
