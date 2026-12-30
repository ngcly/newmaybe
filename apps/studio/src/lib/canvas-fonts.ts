/** A canvas font shorthand and the text that will be drawn with it. */
export type CanvasText = readonly [font: string, text: string];

/**
 * Loads the web fonts a canvas is about to draw with. A canvas uses whatever is loaded at the moment
 * of `fillText` and never repaints, and the shared Chinese faces are sliced by character: a slice is
 * only fetched once one of its characters is asked for. So each font is requested with its own text;
 * `document.fonts.ready` alone only waits for what the page itself already uses.
 * Never rejects: offline, the export goes ahead in the fallback fonts.
 */
export async function loadCanvasFonts(texts: readonly CanvasText[]): Promise<boolean> {
  const done = await Promise.allSettled(
    texts.filter(([, text]) => text).map(([font, text]) => document.fonts.load(font, text)),
  );
  return done.every((r) => r.status === 'fulfilled' && r.value.length > 0);
}
