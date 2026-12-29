import { useState, useEffect, useRef, useCallback } from 'react';
import { sendAIChat, AI_MAX_TOTAL_CHARS } from '@newmaybe/ai-client';
import {
  currentId,
  newThread,
  restoreThreads,
  prefix,
  selected,
  readSettings,
  storeSettings,
} from '../lib/conversation-storage';
import { prepare, finish } from '../lib/assistant';
import { books, type Book } from '../lib/library';
import { fetchAllContent, type ContentItem } from '../utils/rag';
import { useFreeTurns } from './useFreeTurns';
import { useRequestSession } from './useRequestSession';
import type { Thread, Settings, Message } from '../types';

function entry() {
  const params = new URLSearchParams(location.search);
  const query = params.get('q')?.trim();
  const work = params.get('read');
  const book = params.get('book');
  const index = Number(params.get('chapter') || 0);
  const draft = new URLSearchParams(location.hash.slice(1)).get('draft');
  const history = restoreThreads();
  const fresh = !!(query || work || book || draft);
  const saved = !fresh && history.find((t) => t.id === currentId());
  const thread = saved || newThread();
  if (fresh) {
    thread.draft = draft || query || '';
    if (work) thread.pins = [work];
    if (book && /^\w+$/.test(book) && Number.isSafeInteger(index) && index >= 0)
      thread.chapter = { id: book, index };
  }
  return { history, thread, fresh, query: draft ? undefined : query };
}
function message(role: Message['role'], text: string): Message {
  return {
    role,
    text,
    id: crypto.randomUUID(),
    timestamp: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
  };
}
export function useChat() {
  const [start] = useState(entry);
  const [thread, setThread] = useState(start.thread);
  const [saved, setSaved] = useState(start.history);
  const [settings, setSettings] = useState(readSettings);
  const [corpus, setCorpus] = useState<ContentItem[]>([]);
  const [library, setLibrary] = useState<Book[]>([]);
  const [indexStatus, setIndexStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [storageError, setStorageError] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const { begin, cancel } = useRequestSession();
  const quota = useFreeTurns();
  const sent = useRef(false);
  const pending = useRef<Promise<ContentItem[] | undefined> | null>(null);
  const reload = useCallback(() => {
    setIndexStatus('loading');
    pending.current = fetchAllContent()
      .then((items) => {
        setCorpus(items);
        setIndexStatus('ready');
        return items;
      })
      .catch(() => {
        setIndexStatus('error');
        return undefined;
      });
  }, []);
  useEffect(() => {
    if (start.fresh) window.history.replaceState({}, '', location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
    void books()
      .then(setLibrary)
      .catch(() => {
        /* on-demand retry when opening a book */
      });
  }, [start, reload]);
  const remember = useCallback((t: Thread) => {
    try {
      sessionStorage.setItem(selected, t.id);
      if (t.messages.length || t.draft || t.pins.length || t.chapter)
        localStorage.setItem(prefix + t.id, JSON.stringify(t));
      else localStorage.removeItem(prefix + t.id);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    remember(thread);
  }, [thread, remember]);
  function change(patch: Partial<Thread>) {
    setThread((t) => ({ ...t, ...patch, updated: Date.now() }));
  }
  function stop() {
    cancel();
    setOutput(null);
  }
  function switchTo(next?: Thread) {
    sent.current = true;
    stop();
    const target = next ?? newThread();
    setSaved((prev) =>
      [thread, ...prev.filter((t) => t.id !== thread.id)].filter(
        (t) => t.messages.length || t.draft || t.pins.length || t.chapter,
      ),
    );
    setThread(target);
  }
  function remove(id: string) {
    if (!confirm('删除这段对话和其中的草稿？')) return;
    try {
      localStorage.removeItem(prefix + id);
    } catch {
      setStorageError(true);
      return;
    }
    setSaved((prev) => prev.filter((t) => t.id !== id));
    if (thread.id === id) {
      stop();
      setThread(newThread());
    }
  }
  function updateMessage(id: string, patch: Partial<Message>) {
    setThread((t) => ({
      ...t,
      updated: Date.now(),
      messages: t.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  }
  async function send(text = thread.draft, retry = false) {
    const q = text.trim();
    if (!q) return;
    const request = begin();
    if (!request) return;
    sent.current = true;
    const before = retry
      ? thread.messages.slice(0, thread.messages.at(-1)?.failed ? -2 : -1)
      : thread.messages;
    const user = message('user', q);
    change({ draft: retry ? thread.draft : '', messages: [...before, user] });
    setOutput('');
    let materials: Pick<Message, 'references' | 'tools'> = {};
    try {
      const needsIndex =
        thread.pins.length > 0 ||
        /《|“|林|\bLin\b|出处|出自|共读|诗|站内|作品|花园|雅集|文章|原文|哪篇|一期一文|第[一二\d]+期/i.test(
          q,
        );
      const source = needsIndex && indexStatus === 'loading' ? await pending.current : corpus;
      if (!request.isCurrent()) return;
      const turn = await prepare(
        q,
        { ...thread, messages: before },
        source ?? [],
        library,
        !source || indexStatus === 'error',
      );
      if (!request.isCurrent()) return;
      materials = { references: turn.result.references, tools: turn.result.tools };
      let response = turn.answer;
      if (!response) {
        if (settings.provider === 'free' && !quota.available())
          throw Error('今天的免费额度已用完，可在设置中切换到自己的模型。');
        if (settings.provider !== 'free' && !settings.apiKey)
          throw Error('请先在设置中填写 API 密钥。');
        if (settings.provider === 'free' && q.length > Math.floor(AI_MAX_TOTAL_CHARS / 3))
          throw Error('内容过长，请分段发送或切换到自己的模型。');
        const prior = before
          .filter((m) => !m.failed && m.text.trim())
          .slice(-24)
          .map((m) => ({ role: m.role, content: m.print?.text || m.text }));
        response = await sendAIChat({
          ...settings,
          mode: 'garden_chat',
          messages: [
            { role: 'system', content: turn.prompt },
            ...prior,
            { role: 'user', content: q },
          ],
          signal: request.signal,
          onToken: (_, combined) => {
            if (request.isCurrent()) setOutput(combined.split('[[')[0]);
          },
        });
        if (!request.isCurrent()) return;
        if (!response.trim()) throw Error('没有收到内容，请再试一次。');
        if (settings.provider === 'free') quota.decrementFreeTurns();
      }
      const reply = { ...message('assistant', ''), ...finish(response, turn.result) };
      setThread((t) => ({
        ...t,
        chapter: t.chapter === thread.chapter ? turn.reading : t.chapter,
        messages: [...t.messages, reply],
        updated: Date.now(),
      }));
    } catch (e) {
      if (!request.isCurrent()) return;
      const failure = {
        ...message(
          'assistant',
          '【错误反馈】' + (e instanceof Error ? e.message : '请求失败，请重试。'),
        ),
        ...materials,
        failed: true,
      };
      setThread((t) => ({ ...t, messages: [...t.messages, failure] }));
    } finally {
      if (request.finish()) setOutput(null);
    }
  }
  useEffect(() => {
    if (indexStatus !== 'loading' && start.query && !sent.current) {
      sent.current = true;
      void send(start.query);
    }
  });
  const threads = [thread, ...saved.filter((t) => t.id !== thread.id)].filter(
    (t) => t.messages.length || t.draft || t.chapter || t.pins.length,
  );
  return {
    thread,
    threads,
    change,
    updateMessage,
    remove,
    switchTo,
    output,
    stop,
    send,
    corpus,
    library,
    indexStatus,
    reload,
    settings,
    saveSettings: (value: Settings) => {
      storeSettings(value);
      setSettings(readSettings());
    },
    storageError,
    ...quota,
  };
}
export type Chat = ReturnType<typeof useChat>;
