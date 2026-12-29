import type { Suggestion } from '../types';

export const DAILY_FREE_LIMIT = 20;

export const SUGGESTIONS: Suggestion[] = [
  { name: 'DeepSeek 官方', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  {
    name: '硅基流动 (SiliconFlow)',
    url: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
  },
  { name: '月之暗面 (Kimi)', url: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  {
    name: '阿里通义千问',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  { name: '智谱 AI (GLM)', url: 'https://open.bigmodel.cn/api/paas/v1', model: 'glm-4-flash' },
  { name: 'OpenAI 官方', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    name: 'Gemini 官方',
    url: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
  },
];
