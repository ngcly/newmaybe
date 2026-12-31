export const AI_STORAGE_KEYS = {
  provider: 'newmaybe_ai_provider',
  model: 'newmaybe_ai_model',
  apiKey: 'newmaybe_api_key',
  customBaseUrl: 'newmaybe_custom_base_url',
} as const;

/**
 * Shared by browser clients and the free Worker endpoint. Keeping this below
 * the Worker's byte limit leaves enough room for UTF-8 encoding and JSON.
 */
export const AI_MAX_TOTAL_CHARS = 7_000;
export const AI_MAX_MESSAGES = 30;
export const AI_MAX_BODY_BYTES = 32 * 1024;

export const AI_DEFAULT_MODELS = {
  free: 'workers-ai',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
} as const;

export type AIProvider = 'free' | 'openai' | 'gemini' | 'custom';
export type AIMode =
  'garden_chat' | 'ego_mirror' | 'capture_md' | 'studio_prompt' | 'study_critique';

function assertHttpUrl(raw: string): string {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('自定义 API 地址必须使用 http 或 https 协议');
  }
  return raw.replace(/\/$/, '');
}

export function createGeminiRequest(
  baseUrl: string,
  model: string,
  apiKey: string,
): { url: string; headers: Record<string, string> } {
  const cleanBaseUrl = assertHttpUrl(baseUrl || 'https://generativelanguage.googleapis.com');
  return {
    url: `${cleanBaseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
  };
}

/** Code-point-safe slice by UTF-16 length budget so surrogate pairs are never split. */
function sliceSafe(text: string, maxUnits: number): string {
  if (maxUnits <= 0 || !text) return '';
  if (text.length <= maxUnits) return text;
  let end = maxUnits;
  const code = text.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return text.slice(0, end);
}

export interface ChatMessageLike {
  role: string;
  content: string;
}

/** Keep the system prompt plus the newest conversation turns within a limit. */
export function fitMessagesToCharBudget<T extends ChatMessageLike>(
  messages: T[],
  maxChars = AI_MAX_TOTAL_CHARS,
): T[] {
  let low = 0;
  let high = Math.min(maxChars, AI_MAX_TOTAL_CHARS);
  let fitted = fitMessages(messages, high);
  const encoder = new TextEncoder();
  const fits = (value: T[]) =>
    encoder.encode(JSON.stringify({ messages: value })).byteLength <= AI_MAX_BODY_BYTES;
  if (fits(fitted)) return fitted;

  // Escaped control characters can take six JSON bytes per character.
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(fitMessages(messages, middle))) low = middle;
    else high = middle - 1;
  }
  fitted = fitMessages(messages, low);
  return fitted;
}

function fitMessages<T extends ChatMessageLike>(messages: T[], maxChars: number): T[] {
  if (maxChars <= 0 || messages.length === 0) return [];

  const systemIndex = messages.findIndex((message) => message.role === 'system');
  const systemMessage = systemIndex >= 0 ? messages[systemIndex] : undefined;
  const conversation = messages
    .filter((message, index) => index !== systemIndex && message.content.length > 0)
    .slice(-(AI_MAX_MESSAGES - (systemMessage ? 1 : 0)));
  const latestLength = conversation.at(-1)?.content.length ?? 0;
  const latestReserve = Math.min(latestLength, Math.floor(maxChars / 3));

  let remaining = maxChars;
  let fittedSystem: T | undefined;
  if (systemMessage) {
    const systemBudget = Math.max(0, maxChars - latestReserve);
    fittedSystem = {
      ...systemMessage,
      content: sliceSafe(systemMessage.content, systemBudget),
    };
    remaining -= fittedSystem.content.length;
  }

  const fittedConversation: T[] = [];
  for (let index = conversation.length - 1; index >= 0 && remaining > 0; index -= 1) {
    const message = conversation[index];
    const truncated = message.content.length > remaining;
    // Preserve the start (task/prompt) of a truncated message rather than chopping from the front.
    const content = truncated ? sliceSafe(message.content, remaining) : message.content;
    if (!content) break;
    fittedConversation.unshift({
      ...message,
      content,
    });
    remaining -= content.length;
    if (truncated) break;
  }

  return fittedSystem?.content ? [fittedSystem, ...fittedConversation] : fittedConversation;
}

interface AIResponsePayload {
  error?: string | { message?: string };
  message?: string;
  response?: string;
  text?: string;
  content?: string;
  choices?: Array<{
    message?: { content?: string };
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
}

function extractText(payload: AIResponsePayload): string {
  return (
    payload.response ??
    payload.text ??
    payload.content ??
    payload.choices?.[0]?.message?.content ??
    payload.choices?.[0]?.delta?.content ??
    ''
  );
}

export async function readAIResponse(
  response: Response,
  onToken?: (token: string, accumulated: string) => void,
): Promise<string> {
  let result = '';
  for await (const token of streamAIText(response)) {
    result += token;
    onToken?.(token, result);
  }
  return result;
}

// The Worker also needs to distinguish visible text from an empty/failed stream.
export async function* streamAIText(response: Response): AsyncGenerator<string> {
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string | { message?: string };
    };
    const error = typeof payload.error === 'string' ? payload.error : payload.error?.message;
    throw new Error(error || `AI request failed (${response.status})`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream')) {
    const payload = (await response.json()) as AIResponsePayload;
    if (payload.error)
      throw new Error(
        typeof payload.error === 'string' ? payload.error : payload.error.message || 'AI 回复失败',
      );
    const text = extractText(payload);
    if (text) yield text;
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('Response body is not readable');

  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = '';
  let eventData: string[] = [];
  let completed = false;

  const dispatch = (): string | null => {
    const data = eventData.join('\n').trim();
    const isError = eventName === 'error';
    eventName = '';
    eventData = [];
    if (data === '[DONE]') return null;
    if (!data) return '';
    let payload: AIResponsePayload;
    try {
      payload = JSON.parse(data) as AIResponsePayload;
    } catch {
      throw new Error(isError ? data : 'AI 回复格式损坏，请重试。');
    }
    if (isError || payload.error) {
      const error = typeof payload.error === 'string' ? payload.error : payload.error?.message;
      throw new Error(error || payload.message || 'AI 回复失败，请重试。');
    }
    if (payload.choices?.some((choice) => choice.finish_reason)) completed = true;
    return extractText(payload);
  };

  const consume = (line: string): string | null => {
    if (!line) return dispatch();
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    if (line.startsWith('data:')) eventData.push(line.slice(5).replace(/^ /, ''));
    return '';
  };

  try {
    while (true) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      if (chunk.done) lines.push(buffer, '');
      for (const line of lines) {
        const token = consume(line);
        if (token === null) return;
        if (token) yield token;
      }
      if (chunk.done) {
        if (!completed) throw new Error('AI 回复意外中断，请重试。');
        return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export interface SendAIChatOptions {
  provider: string;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  freeEndpoint?: string;
  mode?: AIMode;
  messages: ChatMessageLike[];
  stream?: boolean;
  temperature?: number;
  signal?: AbortSignal;
  onToken?: (token: string, accumulated: string) => void;
  freeFetch?: (endpoint: string, init: RequestInit) => Promise<Response>;
}

/**
 * Unified chat transport shared by ai, study and studio.
 * Supports free Cloudflare Workers AI channel, OpenAI-compatible endpoints, and Gemini.
 */
export async function sendAIChat(options: SendAIChatOptions): Promise<string> {
  const {
    provider,
    model = '',
    apiKey = '',
    baseUrl = '',
    freeEndpoint = '/api/chat',
    mode,
    messages,
    stream = true,
    temperature,
    signal,
    onToken,
    freeFetch,
  } = options;

  if (provider === 'gemini' && apiKey) {
    const systemMessage = messages.find((m) => m.role === 'system');
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
    const req = createGeminiRequest(baseUrl, model || AI_DEFAULT_MODELS.gemini, apiKey);
    const response = await fetch(req.url, {
      method: 'POST',
      headers: req.headers,
      signal,
      body: JSON.stringify({
        ...(systemMessage
          ? { systemInstruction: { parts: [{ text: systemMessage.content }] } }
          : {}),
        contents,
        ...(temperature !== undefined ? { generationConfig: { temperature } } : {}),
      }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string | { message?: string };
      };
      const error = typeof payload.error === 'string' ? payload.error : payload.error?.message;
      throw new Error(error || `Gemini 请求失败 (${response.status})`);
    }
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (text) onToken?.(text, text);
    return text;
  }

  if (provider !== 'free' && apiKey) {
    const endpointBase = assertHttpUrl(baseUrl || 'https://api.openai.com/v1');
    const url = endpointBase.endsWith('/chat/completions')
      ? endpointBase
      : `${endpointBase}/chat/completions`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal,
      body: JSON.stringify({
        model: model || AI_DEFAULT_MODELS.openai,
        messages,
        stream,
        ...(temperature !== undefined ? { temperature } : {}),
      }),
    });
    return readAIResponse(response, onToken);
  }

  const transport = freeFetch ?? (await import('./free-ai')).fetchFreeAI;
  const response = await transport(freeEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      ...(mode ? { mode } : {}),
      messages: fitMessagesToCharBudget(messages),
    }),
  });
  return readAIResponse(response, onToken);
}
