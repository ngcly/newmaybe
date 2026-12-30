import { places, outbound, limit, type Target } from '../lib/transfer';
import type { Citation } from '@newmaybe/content/citation';
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export function download(text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = '禅意写作.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
// Native buttons can collapse the selection before click. Capture it before focus moves.
export function bindQuote(button: HTMLElement, source: HTMLElement, citation?: Citation) {
  let held = '';
  function selectedText() {
    const selection = window.getSelection();
    if (
      !selection?.rangeCount ||
      selection.isCollapsed ||
      !source.contains(selection.anchorNode) ||
      !source.contains(selection.focusNode)
    )
      return '';
    const range = selection.getRangeAt(0).toString();
    return range.trim() && source.textContent?.includes(range) ? range : '';
  }
  button.onpointerdown = () => {
    held = selectedText();
  };
  button.onpointercancel = () => {
    held = '';
  };
  button.onclick = (event) => {
    const excerpt = (event.detail && held) || selectedText();
    held = '';
    preview(excerpt || source.textContent!, excerpt ? '原作选段' : '原作全文', 'card', citation);
  };
}
export function preview(
  text: string,
  scope: string,
  dest: Target = 'manuscript',
  citation?: Citation,
) {
  const dialog = el<HTMLDialogElement>('transfer');
  const passage = el<HTMLTextAreaElement>('passage');
  const where = el<HTMLSelectElement>('where');
  const send = el<HTMLButtonElement>('send');
  const note = el('pass-note');
  const copy = el('copy');
  el('scope').textContent = scope;
  el('credit').textContent = citation
    ? '来源　' + citation.author + ' · ' + citation.title + ' · ' + citation.date
    : '';
  passage.value = text;
  where.replaceChildren();
  for (const [key, [label]] of Object.entries(places)) {
    if (citation && (key === 'graph' || key === 'ai')) continue;
    where.add(new Option(label, key));
  }
  where.value = dest;
  const url = () => outbound(where.value as Target, text, citation);
  function check() {
    const long = url().length > limit;
    note.textContent = !text.trim()
      ? '还没有正文。'
      : long
        ? '链接过长，请复制或下载全文。'
        : where.value === 'ai'
          ? '只带到园丁输入框，由你决定是否发送。'
          : where.value === 'graph'
            ? '在新页面确认后才加入私人沙盒。'
            : '在新页面打开独立副本。请在工坊确认收入作品库。';
    send.disabled = long || !text.trim();
  }
  check();
  where.onchange = check;
  send.onclick = () => {
    window.open(url(), '_blank', 'noopener,noreferrer');
    dialog.close();
  };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      note.textContent = '已复制';
    } catch {
      passage.select();
      note.textContent = '已选中，请手动复制。';
    }
  };
  el('export').onclick = () => download(text);
  el('dismiss').onclick = () => dialog.close();
  dialog.onclose = () => {
    passage.value = '';
    where.onchange = send.onclick = copy.onclick = el('export').onclick = null;
  };
  dialog.showModal();
}
