import { threadLabel } from '../lib/conversation-storage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X, Trash2, Check } from 'lucide-react';
import { AI_DEFAULT_MODELS } from '@newmaybe/ai-client';
import type { Chat } from '../hooks/useChat';
import type { ProviderType, Settings } from '../types';
import { SUGGESTIONS, DAILY_FREE_LIMIT } from '../constants';
import { tools, type Tool } from '../lib/tools';
import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';

export function Panel({
  open,
  title,
  close,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open) dialog.showModal();
    else dialog.close();
  }, [open]);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={'sheet' + (wide ? ' wide' : '')}
      onCancel={close}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button aria-label="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function SettingsPanel({ chat, close }: { chat: Chat; close: () => void }) {
  const [form, set] = useState<Settings>(chat.settings);
  const [warning, warn] = useState('');
  const { provider, apiKey, baseUrl, model } = form;
  function changeProvider(kind: ProviderType) {
    set({
      provider: kind,
      model: AI_DEFAULT_MODELS[kind],
      apiKey: '',
      baseUrl:
        kind === 'openai'
          ? 'https://api.openai.com/v1'
          : kind === 'gemini'
            ? 'https://generativelanguage.googleapis.com'
            : '',
    });
  }
  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault();
        if (provider !== 'free') {
          try {
            const url = new URL(baseUrl);
            if (
              url.protocol !== 'https:' &&
              !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
            )
              throw Error();
            if (!apiKey.trim() || !model.trim()) throw Error();
          } catch {
            warn('请填写有效的 HTTPS 地址、模型名称和密钥。');
            return;
          }
        }
        try {
          chat.saveSettings(form);
          close();
        } catch {
          warn('浏览器无法保存，请检查本地存储设置。');
        }
      }}
    >
      <label>
        对话模型
        <select value={provider} onChange={(e) => changeProvider(e.target.value as ProviderType)}>
          <option value="free">免费体验 · Workers AI</option>
          <option value="openai">OpenAI 兼容服务</option>
          <option value="gemini">Gemini</option>
        </select>
      </label>
      {provider === 'free' ? (
        <p>
          本机今日剩余 {chat.freeTurnsLeft} / {DAILY_FREE_LIMIT}{' '}
          次。站内导览、精确查句和本地排版不消耗模型额度。
        </p>
      ) : (
        <>
          <div className="row">
            {SUGGESTIONS.filter(
              (s) => s.url.includes('googleapis') === (provider === 'gemini'),
            ).map((s) => (
              <button
                type="button"
                key={s.name}
                onClick={() =>
                  set({
                    ...form,
                    model: s.model,
                    baseUrl: s.url,
                    apiKey: s.url === baseUrl ? apiKey : '',
                  })
                }
              >
                {s.name}
              </button>
            ))}
          </div>
          <label>
            接口地址
            <input
              type="url"
              required
              value={baseUrl}
              onChange={(e) => set({ ...form, baseUrl: e.target.value, apiKey: '' })}
            />
          </label>
          <label>
            模型名称
            <input
              required
              value={model}
              onChange={(e) => set({ ...form, model: e.target.value })}
            />
          </label>
          <label>
            API 密钥
            <input
              required
              autoComplete="off"
              type="password"
              value={apiKey}
              onChange={(e) => set({ ...form, apiKey: e.target.value })}
            />
          </label>
          <p>
            密钥保存在此浏览器。你的提问、相关对话和参考原文将直接发往所选服务。切回免费体验并保存会移除密钥。
          </p>
        </>
      )}
      {warning && <p role="alert">{warning}</p>}
      <button className="primary">保存设置</button>
    </form>
  );
}
export function HistoryPanel({ chat, close }: { chat: Chat; close: () => void }) {
  return (
    <>
      <p className="muted">对话与草稿保存在当前浏览器。</p>
      <div className="entries">
        {chat.threads.map((t) => (
          <div className="row" key={t.id}>
            <button
              className="grow"
              onClick={() => {
                chat.switchTo(t);
                close();
              }}
            >
              {threadLabel(t)}
            </button>
            <small>{new Date(t.updated).toLocaleDateString('zh-CN')}</small>
            <button aria-label={'删除对话 ' + threadLabel(t)} onClick={() => chat.remove(t.id)}>
              <Trash2 />
            </button>
          </div>
        ))}
        {!chat.threads.length && <p>还没有对话，写下第一句话吧。</p>}
      </div>
    </>
  );
}
export function Picker({ chat, close }: { chat: Chat; close: () => void }) {
  const [query, set] = useState('');
  const pins = chat.thread.pins;
  const results = chat.corpus.filter((d) => d.title.includes(query) || d.content.includes(query));
  return (
    <>
      <input
        className="search"
        placeholder="按篇名或原句查找"
        aria-label="查找作品"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      <div className="row">
        <small>已选 {pins.length} / 4 篇</small>
        <button className="text-action" onClick={close}>
          完成
        </button>
      </div>
      <div className="entries">
        {chat.indexStatus === 'error' ? (
          <button onClick={chat.reload}>主站暂时无法连接，点击重试</button>
        ) : chat.indexStatus === 'loading' ? (
          <p>正在读取作品…</p>
        ) : !results.length ? (
          <p>没有找到匹配的文字</p>
        ) : (
          results.map((d) => {
            const selected = pins.includes(d.id);
            return (
              <button
                key={d.id}
                disabled={!selected && pins.length >= 4}
                aria-pressed={selected}
                onClick={() =>
                  chat.change({
                    pins: selected ? pins.filter((id) => id !== d.id) : [...pins, d.id],
                    chapter: undefined,
                  })
                }
              >
                <span>
                  {d.title}
                  <small>{d.content.slice(0, 44)}</small>
                </span>
                {selected ? <Check /> : d.pubDate}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}
const sections: [string, Tool[]][] = [
  ['主站', ['about', 'writing', 'notes', 'garden']],
  ['图谱', ['graph']],
  ['林下书房', ['library', 'path', 'practice', 'verse']],
  ['创作工坊', ['card', 'poster', 'format', 'inspiration', 'assets']],
  ['实验室', ['writer', 'sound', 'ink', 'float']],
  ['文友雅集', ['club', 'featured', 'archive', 'submit']],
];
export function Directory() {
  return (
    <div className="directory">
      {sections.map(([group, ids]) => (
        <section key={group}>
          <h3>{group}</h3>
          <div className="row">
            {ids.map((id) => (
              <a
                key={id}
                href={resolve(tools[id][1])}
                title={tools[id][2]}
                target="_blank"
                rel="noreferrer"
              >
                {tools[id][0]}
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
