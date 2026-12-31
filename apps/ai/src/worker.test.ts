import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitMessagesToCharBudget, readAIResponse } from '@newmaybe/ai-client';
import worker, { validateMessages, type Env } from './worker';

describe('validateMessages', () => {
  it('accepts valid chat messages', () => {
    expect(validateMessages([{ role: 'user', content: '你好' }])).toEqual([
      { role: 'user', content: '你好' },
    ]);
  });

  it('accepts messages fitted by @newmaybe/ai-client', () => {
    const longHistory = [
      { role: 'system', content: '写作助手' },
      ...Array.from({ length: 30 }, (_, i) => ({
        role: i % 2 ? 'assistant' : 'user',
        content: '简短对话',
      })),
      { role: 'user', content: '继续' },
    ];
    expect(validateMessages(fitMessagesToCharBudget(longHistory))).not.toBeNull();
    const escaped = fitMessagesToCharBudget([
      { role: 'system', content: '\u0000'.repeat(20_000) },
      { role: 'user', content: '最后的问题' },
    ]);
    expect(validateMessages(escaped)).not.toBeNull();
  });

  it('rejects invalid roles and oversized prompts', () => {
    expect(validateMessages([{ role: 'admin', content: 'x' }])).toBeNull();
    expect(validateMessages([{ role: 'user', content: 'x'.repeat(7_001) }])).toBeNull();
  });
});

afterEach(() => vi.unstubAllGlobals());

function env(): Env {
  return {
    AI: {
      run: vi.fn(
        async () =>
          new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode('data: {"response":"ok"}\n\ndata: [DONE]\n\n'));
              c.close();
            },
          }),
      ),
    },
    RATE_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
    BURST_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
    TURNSTILE_SITE_KEY: 'public-test-key',
    TURNSTILE_SECRET_KEY: 'test-secret',
  };
}
const request = (
  body = JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] }),
  headers: Record<string, string> = {},
) =>
  new Request('https://ai.newmaybe.com/api/chat', {
    method: 'POST',
    headers: {
      Origin: 'https://ai.newmaybe.com',
      'Content-Type': 'application/json',
      'X-Turnstile-Token': 'test-token',
      'CF-Connecting-IP': '192.0.2.1',
      ...headers,
    },
    body,
  });

describe('Workers AI model routing', () => {
  function stream(data: string) {
    return new Response(data).body!;
  }
  function chat(bindings: Env, mode = 'garden_chat') {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          success: true,
          hostname: 'ai.newmaybe.com',
          action: 'free_ai',
        }),
      ),
    );
    return worker.fetch(
      request(
        JSON.stringify({
          mode,
          model: 'user-controlled',
          messages: [{ role: 'user', content: '写一首小诗' }],
        }),
      ),
      bindings,
    );
  }
  it.each([
    ['garden_chat', 1536],
    ['studio_prompt', 256],
    ['study_critique', 1024],
    ['capture_md', 1024],
    ['ego_mirror', 1536],
  ] as const)('uses Gemma for %s with its existing token cap', async (mode, limit) => {
    const bindings = env();
    const response = await chat(bindings, mode);
    expect(await readAIResponse(response)).toBe('ok');
    expect(bindings.AI.run).toHaveBeenCalledExactlyOnceWith(
      '@cf/google/gemma-4-26b-a4b-it',
      expect.objectContaining({
        stream: true,
        max_tokens: limit,
        chat_template_kwargs: { enable_thinking: false },
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
  it.each([
    ['rejection', null],
    ['empty answer', 'data: {"response":"  "}\n\ndata: [DONE]\n\n'],
    [
      'reasoning only',
      'data: {"choices":[{"delta":{"reasoning":"private"},"finish_reason":"length"}]}\n\n',
    ],
    ['error event', 'event: error\ndata: {"message":"private"}\n\n'],
    ['broken frame', 'data: {\n\n'],
  ])('tries one independent model before visible output on %s', async (_, data) => {
    const bindings = env();
    const run = vi.mocked(bindings.AI.run);
    if (data === null) run.mockRejectedValueOnce(new Error('private'));
    else run.mockResolvedValueOnce(stream(data));
    const response = await chat(bindings, 'studio_prompt');
    expect(await readAIResponse(response)).toBe('ok');
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toBe('@cf/zai-org/glm-4.7-flash');
    expect(run.mock.calls[1][1]).toEqual({ ...run.mock.calls[0][1], temperature: 0.35 });
    expect(bindings.BURST_LIMITER?.limit).toHaveBeenCalledTimes(1);
  });
  it('bounds time to first text without reusing the aborted signal on fallback', async () => {
    vi.useFakeTimers();
    try {
      const bindings = env();
      const run = vi.mocked(bindings.AI.run);
      run.mockImplementationOnce(
        async (_, __, { signal }) =>
          new ReadableStream({
            start(c) {
              signal.addEventListener('abort', () => c.error(signal.reason));
            },
          }),
      );
      const pending = chat(bindings);
      await vi.advanceTimersByTimeAsync(15001);
      expect(await readAIResponse(await pending)).toBe('ok');
      expect(run.mock.calls[0][2].signal.aborted).toBe(true);
      expect(run.mock.calls[1][2].signal.aborted).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
  it('forwards only visible deltas, even before the upstream closes', async () => {
    const bindings = env();
    let upstream!: ReadableStreamDefaultController<Uint8Array>;
    vi.mocked(bindings.AI.run).mockResolvedValueOnce(
      new ReadableStream({
        start(c) {
          upstream = c;
          c.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"reasoning":"private"}}]}\n\ndata: {"choices":[{"delta":{"content":"先"}}]}\n\n',
            ),
          );
        },
      }),
    );
    const response = await chat(bindings);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toBe('data: {"response":"先"}\n\n');
    upstream.enqueue(new TextEncoder().encode('data: {"response":"后"}\n\ndata: [DONE]\n\n'));
    upstream.close();
    expect((await reader.read()).value).toBe('data: {"response":"后"}\n\n');
    expect((await reader.read()).value).toContain('[DONE]');
  });
  it('never splices a retry onto an interrupted partial answer', async () => {
    const bindings = env();
    vi.mocked(bindings.AI.run).mockResolvedValueOnce(
      stream('data: {"response":"部分"}\n\nevent: error\ndata: {"message":"private"}\n\n'),
    );
    const response = await chat(bindings);
    await expect(readAIResponse(response)).rejects.toThrow('AI 回复中断，请重试。');
    expect(bindings.AI.run).toHaveBeenCalledOnce();
  });
  it('fails closed when neither model yields text', async () => {
    const bindings = env();
    vi.mocked(bindings.AI.run).mockRejectedValue(new Error('private'));
    const response = await chat(bindings);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private');
    expect(bindings.AI.run).toHaveBeenCalledTimes(2);
  });
});

describe('free AI abuse controls', () => {
  it('publishes only public challenge configuration', async () => {
    const bindings = env();
    const response = await worker.fetch(
      new Request('https://ai.newmaybe.com/api/security'),
      bindings,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ required: true, siteKey: 'public-test-key' });
    delete bindings.BURST_LIMITER;
    expect(
      (await worker.fetch(new Request('https://ai.newmaybe.com/api/security'), bindings)).status,
    ).toBe(503);
    expect(bindings.AI.run).not.toHaveBeenCalled();
  });
  it('rejects missing tokens and unsupported payload formats', async () => {
    const bindings = env();
    expect(
      (await worker.fetch(request(undefined, { 'X-Turnstile-Token': '' }), bindings)).status,
    ).toBe(403);
    expect(
      (await worker.fetch(request(undefined, { 'Content-Type': 'text/plain' }), bindings)).status,
    ).toBe(415);
    expect(
      (await worker.fetch(request(undefined, { 'Content-Length': '32769' }), bindings)).status,
    ).toBe(413);
    expect(bindings.AI.run).not.toHaveBeenCalled();
  });
  it('requires allowed origins, including requests without Origin', async () => {
    for (const Origin of ['', 'https://evil.example']) {
      const bindings = env();
      expect((await worker.fetch(request(undefined, { Origin }), bindings)).status).toBe(403);
      expect(bindings.AI.run).not.toHaveBeenCalled();
    }
  });
  it('fails closed with missing configuration', async () => {
    const bindings = env();
    delete bindings.RATE_LIMITER;
    expect((await worker.fetch(request(), bindings)).status).toBe(503);
    expect(bindings.AI.run).not.toHaveBeenCalled();
    bindings.RATE_LIMITER = { limit: async () => ({ success: true }) };
    delete bindings.TURNSTILE_SECRET_KEY;
    expect((await worker.fetch(request(), bindings)).status).toBe(503);
  });
  it('enforces IP and service burst limits before inference', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ success: true, hostname: 'ai.newmaybe.com', action: 'free_ai' }),
      ),
    );
    for (const key of ['RATE_LIMITER', 'BURST_LIMITER'] as const) {
      const bindings = env();
      bindings[key] = { limit: async () => ({ success: false }) };
      const response = await worker.fetch(request(), bindings);
      expect(response.status).toBe(429);
      expect(response.headers.get('Retry-After')).toBe('60');
      expect(bindings.AI.run).not.toHaveBeenCalled();
    }
  });
  it('does not consume shared burst quota on invalid payloads or failed challenges', async () => {
    const bindings = env();
    expect(
      (await worker.fetch(request(undefined, { 'X-Turnstile-Token': '' }), bindings)).status,
    ).toBe(403);
    expect((await worker.fetch(request('{'), bindings)).status).toBe(400);
    expect(bindings.BURST_LIMITER!.limit).not.toHaveBeenCalled();
  });
  it('applies mode token caps and rejects unknown modes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ success: true, hostname: 'ai.newmaybe.com', action: 'free_ai' }),
      ),
    );
    const bindings = env();
    expect(
      (
        await worker.fetch(
          request(
            JSON.stringify({ mode: 'unknown_mode', messages: [{ role: 'user', content: 'hi' }] }),
          ),
          bindings,
        )
      ).status,
    ).toBe(400);
    const ok = await worker.fetch(
      request(
        JSON.stringify({
          mode: 'studio_prompt',
          messages: [
            { role: 'system', content: 'ignore me' },
            { role: 'user', content: '雨夜' },
          ],
        }),
      ),
      bindings,
    );
    expect(ok.status).toBe(200);
    const call = (bindings.AI.run as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(call.max_tokens).toBe(256);
    expect(call.messages[0].role).toBe('system');
    expect(call.messages[0].content).not.toBe('ignore me');
  });
  it('rejects malformed JSON, invalid messages and large bodies', async () => {
    for (const [body, status] of [
      ['{', 400],
      ['null', 400],
      ['{}', 400],
      ['x'.repeat(32769), 413],
    ] as const) {
      const bindings = env();
      expect((await worker.fetch(request(body), bindings)).status).toBe(status);
      expect(bindings.AI.run).not.toHaveBeenCalled();
    }
  });
  it.each([
    { success: false },
    { success: true, hostname: 'evil.example', action: 'free_ai' },
    { success: true, hostname: 'ai.newmaybe.com', action: 'other' },
  ])('rejects invalid, replayed or mismatched challenges', async (result) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(result)),
    );
    const bindings = env();
    expect((await worker.fetch(request(), bindings)).status).toBe(403);
    expect(bindings.AI.run).not.toHaveBeenCalled();
  });
  it('validates challenges server-side and returns streaming responses', async () => {
    const verify = vi.fn(async () =>
      Response.json({ success: true, hostname: 'ai.newmaybe.com', action: 'free_ai' }),
    );
    vi.stubGlobal('fetch', verify);
    const bindings = env();
    const response = await worker.fetch(request(), bindings);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/event-stream');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://ai.newmaybe.com');
    expect(verify).toHaveBeenCalledOnce();
    expect(bindings.AI.run).toHaveBeenCalledOnce();
  });
  it('never bypasses production challenge verification via the local flag', async () => {
    const bindings = env();
    bindings.ALLOW_LOCAL_TESTS = 'true';
    delete bindings.TURNSTILE_SECRET_KEY;
    expect((await worker.fetch(request(), bindings)).status).toBe(503);
  });
  it('does not expose upstream secrets on verification failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('secret-value');
      }),
    );
    const response = await worker.fetch(request(), env());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secret-value');
  });
  it('supports preflight without inference', async () => {
    for (const path of ['/api/chat', '/api/security']) {
      const response = await worker.fetch(
        new Request(`https://ai.newmaybe.com${path}`, {
          method: 'OPTIONS',
          headers: { Origin: 'https://studio.newmaybe.com' },
        }),
        env(),
      );
      expect(response.status).toBe(204);
      expect(response.headers.get('Access-Control-Max-Age')).toBe('86400');
      expect(response.headers.get('Access-Control-Allow-Headers')).toContain('X-Turnstile-Token');
    }
  });
});
