import { draft, sheet, type Draft } from './draft-store';
// One-way import only. Reading the current sheet never depends on the old key.
const key = 'newmaybe_zen_draft';
export function legacy() {
  return localStorage.getItem(key);
}
export async function migrate(raw: string, current: Draft) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const receipt = Array.from(new Uint8Array(bytes)).join('.');
  if (legacy() !== raw) throw Error('旧稿已在其他页面更改，请先关闭旧页并刷新核对。');
  if (current.receipt !== receipt) {
    const result = await draft({ expected: current.revision, value: sheet(raw), receipt });
    if (result.conflict) throw Error('本机稿已变化，请重新核对。');
  }
  const { row } = await draft();
  if (row.receipt !== receipt || row.body !== raw || legacy() !== raw)
    throw Error('旧稿或本机稿已变化，保留两份，请关闭旧页面并核对。');
  localStorage.removeItem(key);
  return row;
}
