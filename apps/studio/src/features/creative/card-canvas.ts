import { CARD_THEMES, POSTER_THEMES, light } from '@newmaybe/design-tokens';
import { ratios, selectedText, type Work } from '../../lib/works';
import { chars, fitHeading, splitPages, wrapLines } from './canvas-text';
const serif = '"Noto Serif SC", "Songti SC", serif';
export function layout(ctx: CanvasRenderingContext2D, w: Work) {
  const poster = w.kind === 'poster',
    excerpt = w.card === 'excerpt';
  const [width, height] = poster ? ratios[w.ratio] : [800, 500];
  const maxWidth = width - (poster ? 160 : 120);
  const top = poster ? (w.title || w.subtitle ? height * 0.22 + 210 : 192) : excerpt ? 110 : 120;
  const limit = poster ? height - 160 : excerpt ? 295 : 350;
  const line = poster ? 50 : !excerpt && w.genre === '诗歌' ? 32 : 38;
  const size = poster ? 32 : 22;
  ctx.font = size + 'px ' + serif;
  const lines = wrapLines(ctx, selectedText(w), maxWidth);
  const pages = splitPages(lines, Math.max(1, Math.floor((limit - top) / line) + 1));
  return { width, height, top, line, size, pages, lines, poster, excerpt, maxWidth };
}
export type Layout = ReturnType<typeof layout>;
export function paint(
  canvas: HTMLCanvasElement,
  w: Work,
  plan: Layout,
  page: number,
  photo?: HTMLImageElement | null,
) {
  const { width, height, top, line, size, pages, poster, excerpt, maxWidth } = plan;
  const scale = poster ? 1 : w.scale;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.textBaseline = 'top';
  const p = poster ? POSTER_THEMES[w.style] : CARD_THEMES[w.style === 'sunset' ? 'paper' : w.style];
  c.fillStyle = p.bg;
  c.fillRect(0, 0, width, height);
  if (photo) {
    const f = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const x = photo.naturalWidth * f,
      y = photo.naturalHeight * f;
    c.globalAlpha = 0.22;
    c.drawImage(photo, (width - x) / 2, (height - y) / 2, x, y);
    c.globalAlpha = 1;
  }
  c.strokeStyle = p.line;
  c.lineWidth = 1;
  const edge = poster ? 40 : 30;
  c.strokeRect(edge, edge, width - edge * 2, height - edge * 2);
  const warnings: string[] = [];
  const rule = (y: number, x: number, end: number) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(end, y);
    c.stroke();
  };
  const draw = (
    value: string,
    x: number,
    y: number,
    font: number,
    color: string,
    align: CanvasTextAlign = 'left',
    space = maxWidth,
  ) => {
    c.fillStyle = color;
    c.textAlign = align;
    c.font = font + 'px ' + serif;
    if (c.measureText(value).width > space) warnings.push('文字超宽，请缩短或换版式');
    c.fillText(value, x, y, space);
  };
  const center = poster && w.align === 'center';
  const align = center ? 'center' : 'left';
  const x = center ? width / 2 : poster ? 80 : 60;
  let adjusted = false;
  if (poster) {
    const accent = POSTER_THEMES[w.style];
    if (w.watermark)
      draw(
        chars(w.watermark)[0],
        width / 2,
        height * 0.24,
        Math.min(width, height) * 0.5,
        accent.watermark,
        'center',
        width,
      );
    c.fillStyle = p.accent;
    c.font = 'italic 20px "Cormorant Garamond", Georgia, serif';
    c.textAlign = align;
    c.fillText('newmaybe.com · Editorial Studio', x, 80);
    for (const [title, y, px, min] of [
      [w.title, height * 0.22, 64, 28],
      [w.subtitle, height * 0.22 + 90, 24, 16],
    ] as const) {
      const fit = fitHeading(c, title, maxWidth, px, min);
      if (fit.truncated) warnings.push('标题已缩小仍超宽，请缩短标题或换版式');
      if (fit.adjusted) adjusted = true;
      c.fillStyle = p.text;
      c.textAlign = align;
      c.fillText(fit.text, x, y);
    }
    rule(top - 60, center ? x - 160 : 80, center ? x + 160 : 400);
    if (w.stamp) {
      c.fillStyle = w.style === 'ochre' || w.style === 'sunset' ? light.ink : p.accent;
      c.fillRect(width - 130, height - 130, 50, 50);
      draw(chars(w.stamp)[0], width - 105, height - 119, 24, light.paper, 'center', 45);
    }
  } else if (excerpt) {
    c.globalAlpha = 0.24;
    draw('“', 48, 42, 80, p.accent);
    c.globalAlpha = 1;
    draw(w.author ? '— ' + w.author : '', 740, 313, 16, p.text, 'right');
    draw(w.source, 740, 341, 14, p.accent, 'right');
    if (w.comment && w.showComment) {
      rule(385, 60, 740);
      draw('随感', 60, 408, 13, p.accent);
      c.font = '14px ' + serif;
      const notes = wrapLines(c, w.comment, 628);
      if (notes.length > 2) warnings.push('随感超过两行，请缩短或关闭随感');
      notes.slice(0, 2).forEach((l, i) => draw(l, 112, 408 + i * 22, 14, p.text, 'left', 628));
    }
  } else {
    if (w.genre === '诗歌') {
      draw(w.title, 60, 60, 16, p.accent, 'left', 510);
      c.font = size + 'px ' + serif;
      if (pages[page].every((l) => c.measureText(l).width < 400)) {
        c.save();
        c.strokeStyle = p.accent;
        for (let i = 1; i <= 5; i++) {
          c.globalAlpha = 0.4 - i * 0.055;
          c.beginPath();
          c.ellipse(615, 315, i * 22, i * 4, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }
    }
    draw(w.date, 740, 60, 16, p.accent, 'right');
    rule(410, 60, 740);
    draw(w.location, 60, 432, 14, p.text, 'left', 292);
    draw(w.mood, 740, 432, 14, p.text, 'right', 292);
  }
  pages[page].forEach((l, i) => draw(l, x, top + i * line, size, p.text, align));
  if (pages.length > 1)
    draw(
      page + 1 + ' / ' + pages.length,
      poster ? width / 2 : 400,
      poster ? height - 100 : 432,
      14,
      p.accent,
      'center',
      72,
    );
  return { warning: [...new Set(warnings)].join('。'), adjusted };
}
