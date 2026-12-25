import { AI_DEFAULT_MODELS, AI_STORAGE_KEYS, sendAIChat } from '@newmaybe/ai-client';

function resolveFreeAIEndpoint(): string {
  if (import.meta.env.VITE_FREE_AI_ENDPOINT) return import.meta.env.VITE_FREE_AI_ENDPOINT;
  const isDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  return isDev ? 'http://localhost:4324/api/chat' : 'https://ai.newmaybe.com/api/chat';
}

// AI 评阅 API 调用函数
export async function fetchAICritique(
  drillTitle: string,
  drillHint: string,
  drillSource: string,
  userDraft: string,
  signal?: AbortSignal,
): Promise<string> {
  const provider = localStorage.getItem(AI_STORAGE_KEYS.provider) || 'free';
  const apiKey = (localStorage.getItem(AI_STORAGE_KEYS.apiKey) || '').trim();
  const model = (localStorage.getItem(AI_STORAGE_KEYS.model) || '').trim();
  const baseUrl = (localStorage.getItem(AI_STORAGE_KEYS.customBaseUrl) || '').trim();

  const systemPrompt = `你是一位精通中国古典文学与诗词歌赋的“古典文学导师（AI园丁）”。请对用户的古风仿写/习作进行雅致、中肯的评阅。
练习题目：「${drillTitle}」
仿写要求：${drillHint}
原作示范：${drillSource}

请严格按以下三部分进行深度点评，并给出修改前后的对比示例：
【意境风神】简评其意象与文气，是否切合古典风味
【声律对仗】简评其句式与平仄，指出出律或对仗不协处
【酌金墨玉】给出针对性的修改建议和润色示范`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `这是我的仿写习作：\n${userDraft}\n\n请点评。` },
  ];

  try {
    const text = await sendAIChat({
      provider,
      model: model || (provider === 'gemini' ? AI_DEFAULT_MODELS.gemini : AI_DEFAULT_MODELS.openai),
      apiKey,
      baseUrl,
      freeEndpoint: resolveFreeAIEndpoint(),
      mode: 'study_critique',
      messages,
      stream: provider === 'free',
      signal,
    });
    return text.trim() || '未获取到点评内容';
  } catch (err) {
    console.warn('API connection failed.', err);
    const detail = err instanceof Error && err.message ? `（${err.message}）` : '';
    throw new Error(`AI 点评服务暂时不可用${detail}，请稍后重试或检查 API 配置。`, {
      cause: err,
    });
  }
}
