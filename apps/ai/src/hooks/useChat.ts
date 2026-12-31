import { useState, useEffect, useRef, useCallback } from 'react';
import { generate } from '../lib/generate';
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
import { gardenMessages, needsWorks } from '../lib/context';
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
  const [status, setStatus] = useState('正在整理…');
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
    if (!pending.current) reload();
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
    setStatus('正在整理…');
    let frame = 0;
    let slowTimer: number | undefined;
    let partial = '';
    let materials: Pick<Message, 'references' | 'tools'> = {};
    try {
      const needsIndex = needsWorks(q, { ...thread, messages: before });
      if (needsIndex && indexStatus === 'loading') setStatus('正在找原文…');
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
        setStatus('正在准备回答…');
        slowTimer = window.setTimeout(() => {
          if (request.isCurrent()) setStatus('还在等待回复，可以停止后重试。');
        }, 8000);
        response = await generate(
          {
            ...settings,
            mode: 'garden_chat',
            messages: gardenMessages(turn.prompt, before, q, settings.provider === 'free'),
            signal: request.signal,
            onToken: (_, combined) => {
              if (!request.isCurrent()) return;
              partial = combined;
              if (!frame)
                frame = requestAnimationFrame(() => {
                  frame = 0;
                  if (request.isCurrent())
                    setOutput(partial.replace(/\[\[tool:[^\]]*(?:\]\]|$)/g, ''));
                });
            },
          },
          quota.reserveFreeTurn,
          (value) => (value.replace(/\[\[tool:[^\]]*\]\]/g, '').trim() ? value : ''),
        );
        if (!request.isCurrent()) return;
      }
      const reply = {
        ...message('assistant', ''),
        ...finish(response, turn.result, turn.candidates),
      };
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
      window.clearTimeout(slowTimer);
      if (frame) cancelAnimationFrame(frame);
      if (request.finish()) setOutput(null);
    }
  }
  useEffect(() => {
    if (!start.query || sent.current) return;
    // Let StrictMode finish its mount/cleanup cycle before starting a cross-site query.
    const timer = window.setTimeout(() => {
      if (!sent.current) void send(start.query);
    }, 0);
    return () => window.clearTimeout(timer);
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
    status,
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
