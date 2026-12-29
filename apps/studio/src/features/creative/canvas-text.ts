/** Fit one heading line without allowing glyphs to cross the poster margins. */
export function fitHeading(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  preferredSize: number,
  minimumSize: number,
): { text: string; adjusted: boolean; truncated: boolean } {
  let size = preferredSize;
  const setFont = () => {
    ctx.font = `normal ${size}px "Noto Serif SC", "Songti SC", serif`;
  };
  setFont();
  while (size > minimumSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    setFont();
  }
  if (ctx.measureText(text).width <= maxWidth)
    return { text, adjusted: size < preferredSize, truncated: false };
  const chars = Array.from(text);
  while (chars.length && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
  return { text: chars.join('') + '…', adjusted: true, truncated: true };
}

export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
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

export function fitEllipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  let result = text;
  while (result && ctx.measureText(`${result}…`).width > maxWidth) result = result.slice(0, -1);
  return `${result}…`;
}
