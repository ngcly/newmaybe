import { printArea } from '../lib/ink';
import { el } from './transfer';

export function proofs(
  ratio: () => number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  wake: () => void,
) {
  const dialog = el<HTMLDialogElement>('print-ink'),
    image = el<HTMLImageElement>('proof-image');
  const link = el<HTMLAnchorElement>('save-ink'),
    status = el('dimensions');
  const transparent = el<HTMLInputElement>('transparent'),
    format = el<HTMLSelectElement>('format'),
    small = el<HTMLInputElement>('small'),
    crop = el<HTMLInputElement>('crop');
  let generation = 0,
    url = '',
    timer = 0;
  function discard() {
    generation++;
    clearTimeout(timer);
    if (url) URL.revokeObjectURL(url);
    url = '';
    link.hidden = image.hidden = true;
    link.removeAttribute('href');
    image.removeAttribute('src');
  }
  function update() {
    discard();
    const key = generation;
    const { width, height, pageW, pageH, left, top } = printArea(
      ratio(),
      format.value,
      small.checked,
      +crop.value / 100,
    );
    el('crop-label').hidden = Math.abs(pageW - width) + Math.abs(pageH - height) < 2;
    const label = width + ' × ' + height + ' px';
    status.textContent = label + ' · 生成中…';
    const failed = () => {
      if (generation === key) status.textContent = '未能生成图片。请选半尺寸重试，或回到画布。';
    };
    timer = window.setTimeout(() => {
      try {
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        const ctx = out.getContext('2d')!;
        if (!transparent.checked) {
          ctx.fillStyle = getComputedStyle(el('ink')).getPropertyValue('--sheet').trim();
          ctx.fillRect(0, 0, width, height);
        }
        ctx.translate(left, top);
        draw(ctx, pageW, pageH);
        out.toBlob((blob) => {
          out.width = out.height = 0;
          if (generation !== key) return;
          if (!blob || !blob.size || blob.type !== 'image/png') return failed();
          const tooBig = blob.size > 8 * 1024 * 1024;
          url = URL.createObjectURL(blob);
          image.src = url;
          image.hidden = false;
          status.textContent =
            label +
            ' · ' +
            (transparent.checked ? '透明底' : '纸底') +
            ' · ' +
            Math.ceil(blob.size / 1024) +
            ' KiB' +
            (tooBig ? ' · 超过工坊的 8 MiB 限制，请选半尺寸。' : '');
          link.download = '墨迹-' + width + '×' + height + '.png';
          link.href = url;
          link.hidden = tooBig;
        }, 'image/png');
      } catch {
        failed();
      }
    }, 90);
  }
  dialog.oninput = update;
  el('freeze').onclick = () => {
    dialog.showModal();
    update();
  };
  el('return-ink').onclick = () => dialog.close();
  dialog.onclose = () => {
    discard();
    wake();
  };
  window.addEventListener('pagehide', () => {
    if (dialog.open) dialog.close();
    discard();
  });
  return dialog;
}
