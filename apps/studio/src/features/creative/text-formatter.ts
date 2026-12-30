import type { ExportFormat } from './types';
const punctuation: Record<string, string> = {
  ',': '，',
  '.': '。',
  '?': '？',
  '!': '！',
  ':': '：',
  ';': '；',
};
const protectedText =
  /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|https?:\/\/[^\s，。！？）]+|!?\[[^\]\n]*\]\([^)\n]*\)|<[^>\n]+>|\b[\w.+-]+@[\w.-]+\.[a-z]+\b)/gi;
export function formatCjkText(text: string, keepSpaces = false) {
  if (!text.trim()) return { output: '', stats: null };
  let spaces = 0,
    symbols = 0;
  const output = text
    .split(protectedText)
    .map((part, i) => {
      if (i % 2) return part;
      const spaced = part
        .replace(/(?<=\p{Script=Han})(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=\p{Script=Han})/gu, () => {
          spaces++;
          return ' ';
        })
        .replace(/(?<=\p{Script=Han})[,.?!:;]|[,.?!:;](?=\p{Script=Han})/gu, (m) => {
          symbols++;
          return punctuation[m];
        });
      return keepSpaces ? spaced : spaced.replace(/(?<=\S) {2,}(?=\S)/g, ' ');
    })
    .join('');
  return {
    output,
    stats: { originalChars: text.length, formattedChars: output.length, spaces, symbols },
  };
}
export function convertToNotionJSON(text: string) {
  return JSON.stringify(
    text
      .split(/\n+/)
      .filter((p) => p.trim())
      .map((content) => ({
        object: 'block',
        type: 'paragraph',
        paragraph: { rich_text: [{ type: 'text', text: { content } }] },
      })),
    null,
    2,
  );
}
export function formatForExport(text: string, format: ExportFormat) {
  if (format === 'markdown')
    return text
      .split('\n')
      .map((p) => (p ? '> ' + p : '>'))
      .join('\n');
  return format === 'notion' ? convertToNotionJSON(text) : text;
}
