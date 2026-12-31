// Note: see .agents/notes/implemented/2026-12-31-ai-garden-context.md
import {
  sendAIChat,
  AI_MAX_TOTAL_CHARS,
  AI_MAX_BODY_BYTES,
  type SendAIChatOptions,
} from '@newmaybe/ai-client';
import type { ReserveTurn } from '../hooks/useFreeTurns';

type RequestOptions = SendAIChatOptions & {
  signal: AbortSignal;
  mode: 'garden_chat' | 'capture_md';
};

async function freeChannel(endpoint: string, init: RequestInit) {
  const { fetchFreeAI } = await import('@newmaybe/ai-client/free-ai');
  const response = await fetchFreeAI(endpoint, init);
  if (response.ok) return response;
  if (response.status === 429) {
    const wait = Number(response.headers.get('Retry-After'));
    throw Error(
      wait > 0 && wait <= 3600
        ? '请求较多，请在 ' + Math.ceil(wait) + ' 秒后重试。'
        : '免费服务暂时繁忙，请稍后重试。',
    );
  }
  if (response.status === 403) throw Error('验证没有通过，请重试并重新完成验证。');
  if (response.status === 413) throw Error('内容过长，请分段发送。');
  if (response.status >= 500) throw Error('免费模型暂时无法回答，请稍后重试或在设置中切换模型。');
  throw Error('这次请求没有成功，请检查内容后重试。');
}

// Apply the same cancellation, quota and non-empty answer rules to both entry points.
export async function generate(
  options: RequestOptions,
  reserve: ReserveTurn,
  clean: (value: string) => string,
) {
  const { signal, messages, provider, mode } = options;
  const free = provider === 'free';
  if (!free && !options.apiKey?.trim()) throw Error('请先在设置中填写 API 密钥。');
  if (
    free &&
    (messages.reduce((n, m) => n + m.content.length, 0) > AI_MAX_TOTAL_CHARS ||
      new TextEncoder().encode(JSON.stringify({ mode, messages })).length > AI_MAX_BODY_BYTES)
  )
    throw Error('这段文字太长，请分段发送或在设置中使用自己的模型。');

  const settle = free ? reserve(signal) : undefined;
  const active = new AbortController();
  const stop = () => active.abort();
  signal.addEventListener('abort', stop, { once: true });
  let completed = false;
  // Allow time for Turnstile. Once text starts, only a stalled stream should time out.
  let timer = setTimeout(stop, free ? 180000 : 90000);
  try {
    signal.throwIfAborted();
    const result = await sendAIChat({
      ...options,
      freeFetch: freeChannel,
      signal: active.signal,
      onToken(token, text) {
        clearTimeout(timer);
        timer = setTimeout(stop, 45000);
        options.onToken?.(token, text);
      },
    });
    active.signal.throwIfAborted();
    const answer = clean(result).trim();
    if (!answer) throw Error('没有收到完整的正文，请重试。');
    completed = true;
    return answer;
  } catch (error) {
    if (!signal.aborted && active.signal.aborted)
      throw Error('等待回复超时，请重试。', { cause: error });
    if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message))
      throw Error('网络连接中断，请联网后重试。', { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    settle?.(completed);
  }
}
