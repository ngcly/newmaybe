import type { Citation } from '@newmaybe/content/citation';
import { resolveSubdomain } from '@newmaybe/content/utils';
import { button, copy, element, label, show, status } from './graph-ui';
import type { Work } from '../lib/graph-index';
type Transfer = 'card' | 'poster' | 'ai';
const titles = { card: '制作卡片', poster: '制作海报', ai: '交给 AI 园丁' };
const resolve = (origin: string) => resolveSubdomain(origin, import.meta.env.DEV);
export function draftDialog(
  value: string,
  dest: Transfer | 'sandbox',
  add?: (value: string) => Promise<boolean>,
  citation?: Citation,
) {
  const dialog = element<HTMLDialogElement>('handoff'),
    input = element<HTMLTextAreaElement>('draft-text');
  const incoming = dest === 'sandbox';
  const info = incoming
    ? '将追加到私人沙盒。若已开启本机保存，草稿也会自动保存。'
    : '确认后，在新标签页打开' + (dest === 'ai' ? ' AI 园丁' : '创作工坊') + '，文字将交给该页面。';
  label('destination', incoming ? '收到一段草稿' : titles[dest]);
  input.value = value;
  show('citation', !!citation);
  label(
    'citation',
    citation ? '来源　' + citation.author + ' ' + citation.source + ' · ' + citation.date : '',
  );
  label('accept', incoming ? '添加到沙盒' : '确认打开 ↗');
  const url = () =>
    resolve(
      dest === 'ai' ? 'https://ai.newmaybe.com/' : 'https://studio.newmaybe.com/?tab=' + dest,
    ) +
    '#' +
    new URLSearchParams({
      draft: input.value,
      ...(citation ? { citation: JSON.stringify(citation) } : {}),
    });
  const validate = () => {
    const long = incoming ? input.value.length > 100000 : url().length > 16000;
    label('draft-info', long ? '文字过长，请缩短后继续，或复制完整文字。' : info);
    button('accept').disabled = long || !input.value.trim();
  };
  input.oninput = validate;
  validate();
  button('cancel').onclick = () => dialog.close();
  button('draft-copy').onclick = async () => {
    const ok = await copy(input.value);
    label('draft-info', ok ? '已复制' : '请手动复制选中的文字');
    if (!ok) input.select();
  };
  button('accept').onclick = async () => {
    if (incoming) {
      button('accept').disabled = true;
      input.readOnly = true;
      try {
        if (!(await add?.(input.value))) {
          label('draft-info', '画布已满，请先复制草稿，整理节点后再添加。');
          return;
        }
      } finally {
        input.readOnly = false;
      }
    } else window.open(url(), '_blank', 'noopener,noreferrer');
    dialog.close();
  };
  dialog.onclose = () => {
    input.value = '';
    button('accept').onclick = null;
  };
  dialog.showModal();
}
export function citationOf(n: Work): Citation {
  return {
    version: 1,
    title: n.title,
    author: n.author || 'newmaybe',
    source: n.source || (n.author ? '' : '《' + n.title + '》'),
    url: n.url,
    date: n.date,
  };
}
function studioText(n: Work) {
  const byline = n.author
    ? [n.author, n.source].filter(Boolean).join(' ')
    : 'newmaybe《' + n.title + '》';
  return n.preview + '\n\n—— ' + byline;
}
export function setupActions(n: Work, permalink: string) {
  element<HTMLAnchorElement>('original').href = n.url;
  element<HTMLAnchorElement>('node-ai').href =
    resolve('https://ai.newmaybe.com/') + '?read=' + encodeURIComponent(n.id);
  show('read-more', false);
  button('more').setAttribute('aria-expanded', 'false');
  label('more', '更多 ＋');
  button('more').onclick = () => {
    const open = element('read-more').hidden;
    show('read-more', open);
    button('more').setAttribute('aria-expanded', String(open));
    label('more', open ? '收起 −' : '更多 ＋');
  };
  const citation = citationOf(n);
  button('btn-send-to-card').onclick = () => draftDialog(n.preview, 'card', undefined, citation);
  button('btn-send-to-studio').onclick = () =>
    draftDialog(n.preview, 'poster', undefined, citation);
  button('copy-text').onclick = async () =>
    status((await copy(studioText(n))) ? '原句和出处已复制' : '无法访问剪贴板，请手动选择原文。');
  button('copy-link').onclick = async () =>
    status(
      (await copy(location.origin + permalink))
        ? '位置链接已复制'
        : '无法访问剪贴板，请复制浏览器地址。',
    );
}
