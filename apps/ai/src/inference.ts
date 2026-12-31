// Note: see .agents/notes/implemented/2026-12-31-ai-garden-quality.md
import { streamAIText } from '@newmaybe/ai-client';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const models = {
  primary: '@cf/google/gemma-4-26b-a4b-it',
  fallback: '@cf/zai-org/glm-4.7-flash',
} as const;

export function modelInput(model: string, messages: ChatMessage[], maxTokens: number) {
  return {
    messages,
    stream: true,
    max_tokens: maxTokens,
    ...(model === models.fallback ? { temperature: 0.35 } : {}),
    // Short modes such as Studio have only 256 tokens for the visible answer.
    chat_template_kwargs: { enable_thinking: false },
  };
}

export interface WorkersAI {
  run(
    model: string,
    input: ReturnType<typeof modelInput>,
    options: { signal: AbortSignal },
  ): Promise<ReadableStream<Uint8Array>>;
}

const headers = { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' };
const encoder = new TextEncoder();
function frame(response: string) {
  return encoder.encode('data: ' + JSON.stringify({ response }) + '\n\n');
}

async function openStream(
  ai: WorkersAI,
  model: string,
  input: ReturnType<typeof modelInput>,
  requestSignal: AbortSignal,
) {
  const attempt = new AbortController();
  const signal = AbortSignal.any([requestSignal, attempt.signal]);
  const timeout = setTimeout(() => attempt.abort(), 15000);
  let text: AsyncGenerator<string>;
  let initial: string;
  try {
    signal.throwIfAborted();
    const source = await ai.run(model, input, { signal });
    if (!(source instanceof ReadableStream)) throw Error('Missing inference stream');
    text = streamAIText(new Response(source, { headers }));
    // Do not commit HTTP 200 on metadata, reasoning tokens or a whitespace-only answer.
    let first = await text.next();
    while (!first.done && !first.value.trim()) first = await text.next();
    if (first.done) throw Error('Empty inference stream');
    initial = first.value;
  } finally {
    clearTimeout(timeout);
  }

  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(frame(initial));
    },
    async pull(controller) {
      const next = await text.next().catch(() => null);
      if (!next || next.done) {
        // Once text is visible, never append a second model's answer to the first one.
        controller.enqueue(
          encoder.encode(
            next
              ? 'data: [DONE]\n\n'
              : 'event: error\ndata: {"message":"AI 回复中断，请重试。"}\n\n',
          ),
        );
        controller.close();
      } else {
        controller.enqueue(frame(next.value));
      }
    },
    async cancel() {
      attempt.abort();
      await text.return(undefined);
    },
  });
}

export async function infer(
  ai: WorkersAI,
  messages: ChatMessage[],
  maxTokens: number,
  cors: Record<string, string>,
  signal: AbortSignal,
) {
  const run = (model: string) =>
    openStream(ai, model, modelInput(model, messages, maxTokens), signal);
  let stream;
  try {
    stream = await run(models.primary);
  } catch {
    if (signal.aborted) throw Error('Request aborted');
    console.warn('Garden primary model unavailable before first text. Trying fallback.');
    stream = await run(models.fallback);
  }
  return new Response(stream, { headers: { ...headers, ...cors } });
}
