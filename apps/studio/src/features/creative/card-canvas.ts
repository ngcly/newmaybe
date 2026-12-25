import { CARD_THEMES } from '@newmaybe/design-tokens';
import type { CardTheme, CardType, FragmentForm, ExcerptForm } from './types';
import { loadCanvasFonts } from '../../lib/canvas-fonts';

const SERIF = '"Noto Serif SC", "Songti SC", serif';
const LATIN = '"Cormorant Garamond", Georgia, serif';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const character of paragraph) {
      const candidate = line + character;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = character;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

function fitEllipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  let result = text;
  while (result && ctx.measureText(`${result}…`).width > maxWidth) result = result.slice(0, -1);
  return `${result}…`;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxY: number,
): number {
  const lines = wrapLines(ctx, text, maxWidth);
  const maxLines = Math.max(1, Math.floor((maxY - y) / lineHeight) + 1);
  const visibleLines = lines.slice(0, maxLines);
  if (lines.length > maxLines && visibleLines.length > 0) {
    visibleLines[visibleLines.length - 1] = fitEllipsis(
      ctx,
      visibleLines[visibleLines.length - 1],
      maxWidth,
    );
  }
  visibleLines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  return y + visibleLines.length * lineHeight;
}

// Line pin matching the main site's location icon; an emoji would render in the system colour font.
function drawPin(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const r = size * 0.3;
  const cy = y - size * 0.12;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, cy, r, Math.PI * 0.8, Math.PI * 2.2);
  ctx.lineTo(x, y + size * 0.42);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, cy, r * 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export async function downloadCard(
  cardType: CardType,
  cardTheme: CardTheme,
  scale: number,
  fragForm: FragmentForm,
  excForm: ExcerptForm,
) {
  // 「…」 ends a line that had to be cut short.
  await loadCanvasFonts(
    cardType === 'fragment'
      ? [
          [`italic 16px ${LATIN}`, fragForm.pubDate],
          [`22px ${SERIF}`, `${fragForm.content}…${fragForm.location}${fragForm.mood}`],
        ]
      : [
          [`normal 90px ${LATIN}`, '"'],
          [
            `22px ${SERIF}`,
            `${excForm.content}…— ${excForm.author}${excForm.source}${excForm.comment}`,
          ],
          [`bold 11px ${SERIF}`, '随感'],
        ],
  );

  const width = 800;
  const height = 500;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  const themeColors = CARD_THEMES[cardTheme];

  ctx.fillStyle = themeColors.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = themeColors.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(30, 30, width - 60, height - 60);

  if (cardType === 'fragment') {
    ctx.fillStyle = themeColors.textFaint;
    ctx.font = `italic 16px ${LATIN}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(fragForm.pubDate, width - 60, 60);

    ctx.fillStyle = themeColors.textSoft;
    ctx.font = `22px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    drawWrappedText(ctx, fragForm.content, 60, 120, width - 120, 38, 350);

    ctx.strokeStyle = themeColors.line + '99';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(60, height - 90);
    ctx.lineTo(width - 60, height - 90);
    ctx.stroke();

    ctx.fillStyle = themeColors.textFaint;
    ctx.font = `14px ${SERIF}`;
    ctx.textBaseline = 'middle';
    if (fragForm.location) {
      drawPin(ctx, 66, height - 65, 14);
      ctx.textAlign = 'left';
      ctx.fillText(fragForm.location, 80, height - 65);
    }
    if (fragForm.mood) {
      ctx.textAlign = 'right';
      ctx.fillText(fragForm.mood, width - 60, height - 65);
    }
  } else {
    ctx.fillStyle = themeColors.accent;
    ctx.globalAlpha = 0.15;
    ctx.font = `normal 90px ${LATIN}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('"', 50, 45);
    ctx.globalAlpha = 1.0;

    ctx.fillStyle = themeColors.text;
    ctx.font = `22px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const endY = drawWrappedText(ctx, excForm.content, 60, 110, width - 120, 38, height - 205);

    ctx.fillStyle = themeColors.textSoft;
    ctx.font = `16px ${SERIF}`;
    ctx.textAlign = 'right';
    const authorY = endY + 15 > height - 180 ? height - 170 : endY + 15;
    ctx.fillText(`— ${excForm.author}`, width - 60, authorY);
    if (excForm.source) {
      ctx.fillStyle = themeColors.textFaint;
      ctx.font = `14px ${SERIF}`;
      ctx.fillText(excForm.source, width - 60, authorY + 22);
    }

    if (excForm.comment) {
      const commentStartY = height - 110;
      ctx.strokeStyle = themeColors.line;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(60, commentStartY);
      ctx.lineTo(width - 60, commentStartY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = themeColors.accent;
      ctx.font = `bold 11px ${SERIF}`;
      ctx.textAlign = 'left';
      ctx.fillText('随感', 60, commentStartY + 15);

      ctx.fillStyle = themeColors.textSoft;
      ctx.font = `14px ${SERIF}`;
      drawWrappedText(ctx, excForm.comment, 60, commentStartY + 35, width - 120, 22, height - 50);
    }
  }

  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `newmaybe-card-${cardType}-${cardTheme}-${scale}x.png`;
  link.href = url;
  link.click();
}
