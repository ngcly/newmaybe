export function element<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
export const button = (id: string) => element<HTMLButtonElement>(id);
export function label(id: string, value: string) {
  element(id).textContent = value;
}
export function show(id: string, on: boolean) {
  element(id).hidden = !on;
}
export function text<K extends keyof HTMLElementTagNameMap>(tag: K, value: string, cls = '') {
  const el = document.createElement(tag);
  el.textContent = value;
  el.className = cls;
  return el;
}
export function action(value: string, click: () => void, cls = '') {
  const item = text('button', value, cls);
  item.type = 'button';
  item.onclick = click;
  return item;
}
export function link(value: string, url: string) {
  const item = text('a', value);
  item.href = url;
  item.target = '_blank';
  item.rel = 'noopener noreferrer';
  return item;
}
export function announce(value: string) {
  label('aria-announcer', value);
}
export function status(value: string) {
  label('notice', value);
  show('notice', !!value);
}
export async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
export const typeLabels: Record<string, string> = {
  posts: '文章',
  notes: '笔记',
  memories: '记忆',
  excerpts: '拾遗',
  fragments: '念头',
};
const colors = new Map([
  ['posts', '--ink'],
  ['notes', '--ochre'],
  ['memories', '--ink-soft'],
  ['excerpts', '--ink-faint'],
  ['fragments', '--bamboo'],
]);
export function getNodeColor(group: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(colors.get(group) || '--ochre')
    .trim();
}
const radii = new Map([
  ['posts', 12],
  ['notes', 10],
  ['memories', 9],
  ['excerpts', 8],
  ['fragments', 7],
]);
export function getNodeRadius(group: string) {
  return radii.get(group) ?? 9;
}
export function shortTitle(title: string) {
  const line = title.split(/[。！？\n]/)[0] || title;
  const compact = line.replace(/\s+\([A-Za-z][^)]*\)$/, '') || line;
  const chars = [...compact];
  return chars.slice(0, 16).join('') + (chars.length > 16 ? '…' : '');
}
