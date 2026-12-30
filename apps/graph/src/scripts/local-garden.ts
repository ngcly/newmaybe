import type { GardenIndex } from '../lib/graph-index';
import { restoreArchive, backupOf } from '../lib/workspace';
import { transact, WorkspaceConflict } from '../lib/workspace-store';
import type { GardenData } from './graph-types';
import { button, element, label, show, status } from './graph-ui';

export function downloadJson(prefix: string, value: unknown) {
  const a = document.createElement('a');
  a.download = prefix + Date.now() + '.json';
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function setupLocalGarden(
  index: () => GardenIndex | undefined,
  read: () => GardenData,
  apply: (data: GardenData) => void,
) {
  let revision = 0,
    enabled = false,
    busy = false,
    changed = false,
    conflict = false;
  let channel: BroadcastChannel | undefined;
  const panel = element('sandbox-controls');
  const state = (s: string) => {
    label('save-state', s);
    label('save-local', enabled ? '重试保存' : '保存到本机');
    show('clear-local', revision > 0 && enabled);
    show('load-local', conflict);
    show('save-local', !enabled || changed);
    button('save-local').disabled = busy || conflict;
    button('clear-local').disabled = busy || conflict;
  };
  function stale() {
    conflict = true;
    state('另一标签页已更新本机花园。此页已暂停保存，请先备份再载入新版。');
  }
  async function load() {
    try {
      const row = await transact();
      const data = row.data === null ? undefined : restoreArchive(row.data, index());
      revision = row.revision;
      enabled = !!data;
      conflict = changed = false;
      state(enabled ? '已从本机恢复 · 自动保存中' : '仅在本页暂存，离开前请备份。');
      return data;
    } catch {
      state('无法读取本机花园。当前仅在本页暂存，可导出完整备份。');
    }
  }
  async function init() {
    try {
      channel = new BroadcastChannel('newmaybe.graph.workspace');
      channel.onmessage = (e) => {
        if (e.data > revision) stale();
      };
    } catch {
      /* The transaction still protects against stale writes. */
    }
    return load();
  }
  async function save() {
    if (busy || conflict || !enabled) return;
    busy = true;
    try {
      while (changed && !conflict) {
        changed = false;
        state('正在保存到本机…');
        const row = await transact({ expected: revision, data: backupOf(read()) });
        revision = row.revision;
        channel?.postMessage(revision);
      }
    } catch (error) {
      changed = true;
      if (error instanceof WorkspaceConflict) stale();
    } finally {
      busy = false;
      if (conflict) stale();
      else
        state(
          changed
            ? '保存失败，修改仍在本页。请重试或导出完整备份。'
            : '已保存到本机 · 后续更改自动保存',
        );
    }
  }
  const dirty = () => {
    if (!enabled) return;
    changed = true;
    void save();
  };
  button('save-local').onclick = () => {
    enabled = true;
    dirty();
  };
  button('load-local').onclick = async () => {
    if (busy || !confirm('载入本机新版会替换本页修改。已备份需要保留的内容吗？')) return;
    panel.inert = true;
    const next = await load();
    if (!conflict) apply(next || { nodes: [], links: [] });
    panel.inert = false;
  };
  button('clear-local').onclick = async () => {
    if (busy || conflict || !confirm('从本机和当前页删除所有节点、连线与批注，并关闭自动保存？'))
      return;
    busy = true;
    panel.inert = true;
    try {
      const row = await transact({ expected: revision, data: null });
      revision = row.revision;
      enabled = changed = false;
      channel?.postMessage(revision);
      apply({ nodes: [], links: [] });
      state('本机花园已清除，后续仅在本页暂存。');
    } catch (error) {
      if (error instanceof WorkspaceConflict) stale();
      else state('清除失败，本页内容仍然保留。');
    } finally {
      panel.inert = false;
      busy = false;
      button('save-local').disabled = button('clear-local').disabled = conflict;
    }
  };
  button('backup-garden').onclick = () => downloadJson('newmaybe-garden-v1-', backupOf(read()));
  const file = element<HTMLInputElement>('backup-file');
  button('restore-garden').onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      if (f.size > 32 * 1024 * 1024) throw new Error();
      const next = restoreArchive(JSON.parse(await f.text()), index());
      if (panel.hidden || !confirm('用备份替换当前工作区？原文将按当前公开内容重新读取。')) return;
      apply(next);
      dirty();
      status('已恢复完整备份。');
    } catch {
      status('备份损坏、版本不符或超过 32 MiB，当前花园已保留。');
    }
  };
  window.addEventListener('beforeunload', (e) => {
    if (enabled && (busy || changed)) {
      e.preventDefault();
    }
  });
  return { init, dirty, saved: () => enabled };
}
