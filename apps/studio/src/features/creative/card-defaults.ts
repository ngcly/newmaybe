import type { FragmentForm, ExcerptForm } from './types';
import { localIsoDate } from '@newmaybe/content/authoring';
export const DEFAULT_FRAG: FragmentForm = {
  content: '留白处，自有新可能。',
  mood: '凌晨三点',
  location: '咸宁',
  pubDate: localIsoDate(),
};

export const DEFAULT_EXC: ExcerptForm = {
  content: '语言是一次皮肤的接触：我用我的语言去摩擦另一个人。',
  author: '罗兰·巴特',
  source: '《恋人絮语》',
  comment: '赋予语言以身体的触感，这是最温柔的浪漫。',
  pubDate: localIsoDate(),
  tags: '语言, 情感',
};
