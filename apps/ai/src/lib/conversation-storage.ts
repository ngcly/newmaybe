import { AI_DEFAULT_MODELS, AI_STORAGE_KEYS as keys } from '@newmaybe/ai-client';
import type { Thread, Message, Settings } from '../types';
import { isTool } from './tools';

export const prefix = 'newmaybe.ai.thread.';
export const selected = 'newmaybe.ai.active';
export function newThread(): Thread {
  return { id: crypto.randomUUID(), updated: Date.now(), draft: '', pins: [], messages: [] };
}
function isMessage(m: Message): boolean {
  return (
    !!m &&
    typeof m.id === 'string' &&
    ['assistant', 'user'].includes(m.role) &&
    typeof m.text === 'string' &&
    typeof m.timestamp === 'string' &&
    (m.manuscript === undefined || typeof m.manuscript === 'string') &&
    (!m.references ||
      m.references.every(
        (r) =>
          typeof r?.title === 'string' &&
          typeof r.url === 'string' &&
          typeof r.type === 'string' &&
          (!r.id || typeof r.id === 'string') &&
          (!r.excerpt || typeof r.excerpt === 'string') &&
          (!r.date || typeof r.date === 'string'),
      )) &&
    (!m.tools || m.tools.every(isTool)) &&
    (!m.days ||
      m.days.every(
        (d) =>
          d &&
          typeof d.id === 'string' &&
          typeof d.title === 'string' &&
          typeof d.chapter === 'string' &&
          typeof d.task === 'string' &&
          Number.isInteger(d.index),
      )) &&
    (!m.print ||
      (['card', 'poster'].includes(m.print.kind) &&
        typeof m.print.text === 'string' &&
        ['paper', 'dark', 'bamboo', 'ochre'].includes(m.print.theme) &&
        (!m.print.options || m.print.options.every((o) => typeof o === 'string'))))
  );
}
export function restoreThreads() {
  const threads: Thread[] = [];
  try {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      try {
        const t: Thread = JSON.parse(localStorage.getItem(key)!);
        if (
          t &&
          typeof t.id === 'string' &&
          prefix + t.id === key &&
          typeof t.draft === 'string' &&
          typeof t.updated === 'number' &&
          t.pins.every((id) => typeof id === 'string') &&
          t.messages.every(isMessage) &&
          (!t.chapter || (typeof t.chapter.id === 'string' && Number.isInteger(t.chapter.index)))
        )
          threads.push(t);
      } catch {
        /* Ignore only the invalid entry. */
      }
    }
  } catch {
    /* Continue in memory. */
  }
  return threads.sort((a, b) => b.updated - a.updated);
}
export function migrateConversations() {
  for (const key of ['newmaybe_ai_messages', 'newmaybe_ai_ego_messages']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const messages: Message[] = JSON.parse(raw);
      if (!Array.isArray(messages) || !messages.every(isMessage)) continue;
      const thread = {
        ...newThread(),
        id: key,
        messages: messages
          .filter((m) => !m.id.includes('welcome'))
          .map((m) => (m.id.includes('error') ? { ...m, failed: true } : m)),
      };
      if (thread.messages.length && !localStorage.getItem(prefix + thread.id))
        localStorage.setItem(prefix + thread.id, JSON.stringify(thread));
      localStorage.removeItem(key);
    } catch {
      /* Never discard unreadable or unsaved history. */
    }
  }
}
export function currentId() {
  try {
    return sessionStorage.getItem(selected);
  } catch {
    return null;
  }
}
export function readSettings(): Settings {
  const fallback: Settings = {
    provider: 'free',
    model: AI_DEFAULT_MODELS.free,
    apiKey: '',
    baseUrl: '',
  };
  try {
    const provider = localStorage.getItem(keys.provider);
    if (provider !== 'openai' && provider !== 'gemini') return fallback;
    return {
      provider,
      model: localStorage.getItem(keys.model) || AI_DEFAULT_MODELS[provider],
      baseUrl: localStorage.getItem(keys.customBaseUrl) || '',
      apiKey: localStorage.getItem(keys.apiKey) || '',
    };
  } catch {
    return fallback;
  }
}
export function storeSettings(settings: Settings) {
  const { provider, apiKey, baseUrl, model } = settings;
  // Drop the previous key before changing endpoints, including on a quota failure.
  localStorage.removeItem(keys.apiKey);
  if (provider === 'free') {
    for (const key of Object.values(keys)) localStorage.removeItem(key);
    return;
  }
  localStorage.setItem(keys.provider, provider);
  localStorage.setItem(keys.model, model.trim());
  localStorage.setItem(keys.customBaseUrl, baseUrl.trim());
  localStorage.setItem(keys.apiKey, apiKey.trim());
}
export function threadLabel(t: Thread) {
  return (t.messages[0]?.text || t.draft || '共读作品').slice(0, 50);
}
