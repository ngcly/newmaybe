import { Zip, ZipPassThrough } from 'fflate';
import { download } from '../../lib/files';
import type { Work } from '../../lib/works';
import { paint, type Layout } from './card-canvas';
export async function exportImages(
  w: Work,
  plan: Layout,
  index: number | null,
  signal: AbortSignal,
  photo?: HTMLImageElement | null,
) {
  const canvas = document.createElement('canvas');
  // Inherit the same font and fallback context as the on-page proof.
  canvas.hidden = true;
  document.body.append(canvas);
  try {
    const name =
      w.kind === 'poster'
        ? (w.title || 'poster') + '-' + w.style + '-' + w.ratio.replace(':', '')
        : 'newmaybe-card-' + w.card + '-' + w.style + '-' + w.scale + 'x';
    async function png(i: number) {
      signal.throwIfAborted();
      const { warning } = paint(canvas, w, plan, i, photo);
      if (warning) throw Error(warning);
      const result = await new Promise<Blob>((ok, fail) =>
        canvas.toBlob((b) => (b ? ok(b) : fail()), 'image/png'),
      );
      signal.throwIfAborted();
      return result;
    }
    if (index !== null) {
      const blob = await png(index);
      download(blob, name + (plan.pages.length > 1 ? '-' + (index + 1) : '') + '.png');
      return;
    }
    const parts: BlobPart[] = [];
    const archive = new Zip((err, chunk) => {
      if (err) throw err;
      parts.push(new Uint8Array(chunk));
    });
    for (let i = 0; i < plan.pages.length; i++) {
      const data = await (await png(i)).arrayBuffer();
      const entry = new ZipPassThrough(String(i + 1).padStart(3, '0') + '.png');
      archive.add(entry);
      entry.push(new Uint8Array(data), true);
    }
    signal.throwIfAborted();
    archive.end();
    download(new Blob(parts, { type: 'application/zip' }), name + '.zip');
  } finally {
    canvas.remove();
  }
}
