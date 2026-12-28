import type { ExportFormat } from './types';

export interface FormatStats {
  originalChars: number;
  formattedChars: number;
  spaces: number;
  symbols: number;
}

const CN_RE = /[一-龥]/;
const EN_RE = /[A-Za-z0-9]/;

const PUNCTUATION_MAP: Record<string, string> = {
  ',': '，',
  '.': '。',
  '?': '？',
  '!': '！',
  ':': '：',
  ';': '；',
};

export function formatCjkText(text: string): { output: string; stats: FormatStats | null } {
  if (!text.trim()) {
    return { output: '', stats: null };
  }

  let spaces = 0;
  let symbols = 0;

  let spaced = '';
  for (let i = 0; i < text.length; i++) {
    spaced += text[i];
    if (i < text.length - 1) {
      const current = text[i];
      const next = text[i + 1];
      if ((CN_RE.test(current) && EN_RE.test(next)) || (EN_RE.test(current) && CN_RE.test(next))) {
        spaced += ' ';
        spaces++;
      }
    }
  }

  const normalized = spaced
    .replace(
      /([一-龥])([,.?!:;])|([,.?!:;])([一-龥])/g,
      (match, p1?: string, p2?: string, p3?: string, p4?: string) => {
        symbols++;
        if (p1 && p2) return p1 + (PUNCTUATION_MAP[p2] || p2);
        if (p3 && p4) return (PUNCTUATION_MAP[p3] || p3) + p4;
        return match;
      },
    )
    .replace(/ {2,}/g, ' ');

  return {
    output: normalized,
    stats: {
      originalChars: text.length,
      formattedChars: normalized.length,
      spaces,
      symbols,
    },
  };
}

export function convertToNotionJSON(text: string): string {
  const paragraphs = text.split(/\n+/).filter((p) => p.trim());
  const blocks = paragraphs.map((p) => ({
    object: 'block',
    type: 'paragraph',
    paragraph: {
      rich_text: [{ type: 'text', text: { content: p } }],
    },
  }));
  return JSON.stringify(blocks, null, 2);
}

export function formatForExport(text: string, format: ExportFormat): string {
  if (format === 'markdown') {
    return text
      .split('\n\n')
      .map((p) => `> ${p}`)
      .join('\n>\n');
  }
  if (format === 'notion') {
    return convertToNotionJSON(text);
  }
  return text;
}
