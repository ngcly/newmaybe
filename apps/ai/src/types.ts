import type { Tool } from './lib/tools';
export type ProviderType = 'free' | 'openai' | 'gemini';
export interface Suggestion {
  name: string;
  url: string;
  model: string;
}
export interface Settings {
  provider: ProviderType;
  model: string;
  apiKey: string;
  baseUrl: string;
}
export interface Reference {
  type: string;
  title: string;
  url: string;
  id?: string;
  excerpt?: string;
  date?: string;
}
export interface Reading {
  id: string;
  index: number;
  title: string;
  chapter: string;
  task: string;
  done?: boolean;
}
export type Palette = 'paper' | 'bamboo' | 'dark' | 'ochre';
export interface Print {
  kind: 'card' | 'poster';
  text: string;
  theme: Palette;
  options?: string[];
}
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  references?: Reference[];
  tools?: Tool[];
  days?: Reading[];
  print?: Print;
  manuscript?: string;
  failed?: boolean;
}
export interface Thread {
  id: string;
  updated: number;
  messages: Message[];
  draft: string;
  pins: string[];
  chapter?: { id: string; index: number };
}
