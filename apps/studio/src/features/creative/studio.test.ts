import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertToNotionJSON, formatCjkText, formatForExport } from './text-formatter';
import { fitHeading } from './canvas-text';
import { loadDraft, saveDraft } from '../../lib/draft-storage';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formatCjkText', () => {
  it('returns empty output and null stats for whitespace-only text', () => {
    expect(formatCjkText('   \n  ')).toEqual({ output: '', stats: null });
  });

  it('inserts spaces between CJK and Latin/digits and converts CJK-adjacent punctuation', () => {
    const res = formatCjkText('使用React19构建,拥有100%质感!');
    expect(res.output).toBe('使用 React19 构建，拥有 100%质感！');
    expect(res.stats).toEqual({
      originalChars: '使用React19构建,拥有100%质感!'.length,
      formattedChars: res.output.length,
      spaces: 3,
      symbols: 2,
    });
  });

  it('preserves ASCII punctuation inside pure English phrases and collapses double spaces', () => {
    const res = formatCjkText('Hello, world!  测试');
    expect(res.output).toBe('Hello, world! 测试');
    expect(res.stats?.symbols).toBe(0);
  });
});

describe('formatForExport & convertToNotionJSON', () => {
  it('formats paragraphs for markdown quotes and Notion blocks', () => {
    expect(formatForExport('第一段\n\n第二段', 'markdown')).toBe('> 第一段\n>\n> 第二段');
    expect(formatForExport('纯文本', 'text')).toBe('纯文本');

    const parsed = JSON.parse(convertToNotionJSON('第一段\n\n第二段')) as Array<{
      type: string;
      paragraph: { rich_text: Array<{ text: { content: string } }> };
    }>;
    expect(parsed).toHaveLength(2);
    expect(parsed[0].paragraph.rich_text[0].text.content).toBe('第一段');
    expect(parsed[1].paragraph.rich_text[0].text.content).toBe('第二段');
  });
});

describe('fitHeading', () => {
  function mockCanvasCtx(): CanvasRenderingContext2D {
    let currentSize = 40;
    return {
      get font() {
        return `${currentSize}px serif`;
      },
      set font(value: string) {
        const match = value.match(/(\d+)px/);
        if (match) currentSize = Number(match[1]);
      },
      measureText(text: string) {
        return { width: Array.from(text).length * currentSize } as TextMetrics;
      },
    } as unknown as CanvasRenderingContext2D;
  }

  it('keeps short headings unadjusted', () => {
    const res = fitHeading(mockCanvasCtx(), '林下夜雨', 400, 48, 24);
    expect(res).toEqual({ text: '林下夜雨', adjusted: false, truncated: false });
  });

  it('shrinks font size before truncating when possible', () => {
    const res = fitHeading(mockCanvasCtx(), '一段稍长但能缩小的标题', 300, 40, 20);
    expect(res.adjusted).toBe(true);
    expect(res.truncated).toBe(false);
    expect(res.text).toBe('一段稍长但能缩小的标题');
  });

  it('truncates with ellipsis when even minimum size overflows', () => {
    const res = fitHeading(mockCanvasCtx(), '非常非常长的海报标题文字一定会超出宽度', 200, 40, 20);
    expect(res.adjusted).toBe(true);
    expect(res.truncated).toBe(true);
    expect(res.text.endsWith('…')).toBe(true);
    expect(Array.from(res.text).length).toBeLessThanOrEqual(10);
  });
});

describe('draft-storage', () => {
  it('saves and loads drafts and reports graceful error on QuotaExceededError', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => store.set(key, val),
    });

    expect(loadDraft('missing', { a: 1 })).toEqual({ a: 1 });
    const ok = saveDraft('k', { a: 2 });
    expect(ok.saved).toBe(true);
    expect(loadDraft('k', { a: 1 })).toEqual({ a: 2 });

    vi.stubGlobal('localStorage', {
      getItem: () => '{bad json',
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(loadDraft('k', { a: 1 })).toEqual({ a: 1 });
    const fail = saveDraft('k', { a: 3 });
    expect(fail.saved).toBe(false);
    expect(fail.message).toContain('暂存失败');
  });
});
