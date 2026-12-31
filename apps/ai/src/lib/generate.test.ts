import { afterEach, expect, test, vi } from 'vitest';
import { fetchFreeAI } from '@newmaybe/ai-client/free-ai';
import { generate } from './generate';

vi.mock('@newmaybe/ai-client/free-ai', () => ({ fetchFreeAI: vi.fn() }));
const free = vi.mocked(fetchFreeAI);
const clean = (text: string) => text.trim();
const options = () => ({
  provider: 'free',
  mode: 'garden_chat' as const,
  messages: [{ role: 'user', content: '问候' }],
  signal: new AbortController().signal,
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  free.mockReset();
});

test.each([
  [403, '验证'],
  [413, '分段'],
  [429, '稍后'],
  [503, '切换模型'],
] as const)('free channel maps HTTP %s without charging for an error', async (status, hint) => {
  free.mockResolvedValue(new Response('private provider message', { status }));
  const settle = vi.fn();
  await expect(generate(options(), () => settle, clean)).rejects.toThrow(hint);
  expect(settle).toHaveBeenCalledExactlyOnceWith(false);
  expect(free).toHaveBeenCalledOnce();
});

test('aborts stalled text after the idle timeout and releases its reservation', async () => {
  vi.useFakeTimers();
  let started!: () => void;
  const ready = new Promise<void>((r) => {
    started = r;
  });
  free.mockImplementation(
    async (_, init) =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('data: {"response":"开头"}\n\n'));
            init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
          },
        }),
        { headers: { 'Content-Type': 'text/event-stream' } },
      ),
  );
  const settle = vi.fn();
  const result = generate({ ...options(), onToken: started }, () => settle, clean);
  const pending = expect(result).rejects.toThrow('超时');
  await ready;
  await vi.advanceTimersByTimeAsync(45001);
  await pending;
  expect(settle).toHaveBeenCalledExactlyOnceWith(false);
});

test('never charges or falls through to the free model for a user-selected provider', async () => {
  const reserve = vi.fn();
  const fetch = vi.fn(async () =>
    Response.json({ choices: [{ message: { content: '真实的回应' } }] }),
  );
  vi.stubGlobal('fetch', fetch);
  const own = { ...options(), provider: 'openai', baseUrl: 'https://provider.example/v1' };
  await expect(generate(own, reserve, clean)).rejects.toThrow('密钥');
  await expect(generate({ ...own, apiKey: 'test-key' }, reserve, clean)).resolves.toBe(
    '真实的回应',
  );
  expect(reserve).not.toHaveBeenCalled();
  expect(free).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

test('blocks overly long notes before sending or reserving, and rejects empty results', async () => {
  const settle = vi.fn();
  const reserve = vi.fn(() => settle);
  const input = { ...options(), mode: 'capture_md' as const };
  await expect(
    generate(
      { ...input, messages: [{ role: 'user', content: '想法'.repeat(4000) }] },
      reserve,
      clean,
    ),
  ).rejects.toThrow('分段');
  expect(reserve).not.toHaveBeenCalled();
  expect(free).not.toHaveBeenCalled();
  free.mockResolvedValue(Response.json({ response: '   ' }));
  await expect(generate(input, reserve, clean)).rejects.toThrow('正文');
  expect(settle).toHaveBeenCalledExactlyOnceWith(false);
});
