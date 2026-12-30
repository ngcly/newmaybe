import {
  arrival,
  createWork,
  derive,
  kinds,
  summary,
  type Tab,
  type Kind,
  type Summary,
  type Work,
} from './works';
import { pack, fileText, restoreArchive, limit } from './files';
import { emptyBook, snapshot } from './book';
import type { Attachment, Material } from './material';
import * as db from './storage';
import { legacyDrafts, migrate, type OldDraft } from './migrate';
export interface Draft {
  work: Work;
  dirty: boolean;
  temporary: boolean;
  error?: string;
  stale?: boolean;
  saving?: Promise<void>;
  timer?: number;
}
type LocationState = { tab: Tab; id?: string };
export class Workspace {
  private version = 0;
  private listeners = new Set<() => void>();
  private channel?: BroadcastChannel;
  private opened = new Map<string, Draft>();
  private latest = new Map<Kind, string>();
  private catalog: Summary[] = [];
  private navigation = 0;
  private listing = 0;
  private writes = 0;
  tab: Tab = 'home';
  active?: Draft;
  notice = '';
  legacy: OldDraft[] = [];
  temporary = false;
  busy = false;
  materials: Material[] = [];
  constructor() {
    const { tab, work } = arrival(new URL(location.href));
    const remembered = history.state?.studio;
    const fresh = location.hash || location.search;
    if (fresh) history.replaceState(null, '', location.pathname);
    try {
      this.channel = new BroadcastChannel('newmaybe.studio');
      this.channel.onmessage = () => void this.refresh();
    } catch {
      /* CAS remains authoritative. */
    }
    if (!fresh && remembered) void this.follow(remembered);
    else this.display(tab, work ? this.add(work) : undefined, true);
    try {
      this.legacy = legacyDrafts();
    } catch {
      this.notice = '浏览器未允许读取旧暂存。';
    }
    void this.refresh();
    window.addEventListener(
      'popstate',
      () => void this.follow(history.state?.studio || { tab: 'home' }),
    );
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flush();
      else void this.refresh();
    });
    window.addEventListener('beforeunload', (e) => {
      this.flush();
      if ([...this.opened.values()].some((d) => d.dirty || d.saving)) e.preventDefault();
    });
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.version;
  notify = () => {
    this.version++;
    this.listeners.forEach((f) => f());
  };
  message = (s: string) => {
    this.notice = s;
    this.notify();
  };
  get rows() {
    const map = new Map(this.catalog.map((r) => [r.id, r]));
    for (const [id, d] of this.opened) if (d.dirty || d.saving) map.set(id, summary(d.work));
    return [...map.values()].sort((a, b) => b.updated - a.updated);
  }
  cached = (id: string) => this.opened.get(id);
  refresh = async () => {
    const seq = ++this.listing,
      writes = this.writes;
    try {
      const [items, materials] = await Promise.all([db.list(), db.materials()]);
      if (seq !== this.listing) return;
      // The first read may race an edit before the library is ready. Retry that read
      // instead of losing the other titles or marking the new draft as deleted.
      if (writes !== this.writes) {
        void this.refresh();
        return;
      }
      this.catalog = items;
      this.materials = materials;
      for (const [id, d] of this.opened) {
        if (!d.work.rev || d.saving || items.find((r) => r.id === id)?.rev === d.work.rev) continue;
        if (d === this.active || d.dirty) {
          d.stale = true;
          d.error = '另一页面已更改或删除本稿，请另存副本或载入新版。';
        } else this.opened.delete(id);
      }
      this.notify();
    } catch {
      if (seq === this.listing)
        this.message('无法读取本机作品库。请关闭旧版工坊页面后重试。仍可在本页创作或下载备份。');
    }
  };
  load = async (id: string) => this.opened.get(id)?.work || (await db.read(id));
  collect = () => {
    const d = this.active!;
    const item = snapshot(d.work);
    if (d.dirty) item.revision = d.work.rev + 1;
    this.start('book', { book: { ...emptyBook(), items: [item] } }, d.temporary);
    this.edit({});
  };
  tryBook = async () => {
    if (this.busy) return;
    const token = this.navigation;
    this.busy = true;
    this.message('正在取回三篇公开原文…');
    try {
      const { publicEntries, example } = await import('../features/book/selection');
      const draft = example(await publicEntries(AbortSignal.timeout(10000)));
      if (this.navigation === token) this.start('book', draft);
    } catch {
      if (this.navigation === token)
        this.message('未能取回样书原文。可重试，或从「编一本」开始本机选稿。');
    } finally {
      this.busy = false;
      this.notify();
    }
  };
  material = async (file: Attachment | string) => {
    if (typeof file === 'string') {
      const used = this.rows.filter((r) => r.image === file);
      if (used.length)
        throw Error(
          '仍用于 ' +
            used.map((r) => r.name || r.title || '未命名作品').join('、') +
            '。请先在作品中替换或移除。',
        );
      if (!confirm('从本机永久删除这份素材？')) return;
      await db.removeMaterial(file);
    } else await db.commit([], false, undefined, [file]);
    this.channel?.postMessage(1);
    await this.refresh();
  };
  private add(work: Work, temporary = this.temporary) {
    const d: Draft = { work, dirty: false, temporary };
    this.opened.set(work.id, d);
    return d;
  }
  private display(tab: Tab, d?: Draft, replace = false) {
    this.navigation++;
    if (this.active && this.active !== d) void this.save(this.active);
    this.active = d;
    this.tab = tab;
    this.notice = '';
    if (d) this.latest.set(d.work.kind, d.work.id);
    const state = { studio: { tab, id: d?.work.id } };
    if (replace) history.replaceState(state, '');
    else history.pushState(state, '');
    this.notify();
    window.scrollTo(0, 0);
  }
  private async follow(s: LocationState) {
    if (s.id) return this.open(s.id, true);
    this.display(
      ['home', 'library', 'inspiration', 'assets'].includes(s.tab) ? s.tab : 'home',
      undefined,
      true,
    );
  }
  open = async (id: string, replace = false) => {
    const token = ++this.navigation;
    let d = this.opened.get(id);
    try {
      if (!d) {
        const w = await db.read(id);
        if (token !== this.navigation) return;
        if (w && w.state !== 'trashed') d = this.add(w, false);
      }
      if (d) this.display(d.work.kind, d, replace);
      else {
        this.display('library', undefined, true);
        this.message('该作品已移除或上次仅在页面暂存。');
      }
    } catch {
      this.message('未能读取作品，请重试。');
    }
  };
  go = (tab: Tab) => {
    if (Object.hasOwn(kinds, tab)) {
      const id = this.latest.get(tab as Kind);
      if (id) void this.open(id);
      else this.start(tab as Kind);
    } else this.display(tab);
  };
  start = (kind: Kind, patch: Partial<Work> = {}, temporary = this.temporary) =>
    this.display(kind, this.add({ ...createWork(kind), ...patch }, temporary));
  edit = (delta: Partial<Work>, immediate = false) => {
    const d = this.active;
    if (!d) return;
    if (delta.body !== undefined && d.work.body !== delta.body) delta.range = undefined;
    d.work = { ...d.work, ...delta, updated: Date.now(), legacy: false };
    d.dirty = true;
    this.notify();
    window.clearTimeout(d.timer);
    if (immediate) return void this.save(d, true);
    if (!d.temporary) d.timer = window.setTimeout(() => void this.save(d), 150);
  };
  flush = () => {
    for (const d of this.opened.values()) void this.save(d);
  };
  save = (d: Draft, retry = false): Promise<void> => {
    if (d.saving) return d.saving;
    if (!d.dirty || d.temporary || d.stale || (d.error && !retry)) return Promise.resolve();
    d.error = undefined;
    d.saving = (async () => {
      try {
        while (d.dirty) {
          const current = d.work;
          await db.commit([current]);
          this.writes++;
          d.dirty = current !== d.work;
          const saved = { ...current, rev: current.rev + 1 };
          d.work = { ...d.work, rev: saved.rev };
          this.catalog = [summary(saved), ...this.catalog.filter((w) => w.id !== current.id)];
          this.channel?.postMessage(1);
        }
      } catch (e) {
        d.dirty = true;
        d.stale = e instanceof db.Conflict;
        d.error = d.stale
          ? '另一页面已更新或删除作品。已暂停保存，请另存副本或载入新版。'
          : '暂存失败，修改仍在本页。请重试或下载备份。';
      } finally {
        d.saving = undefined;
        this.notify();
      }
    })();
    this.notify();
    return d.saving;
  };
  keep = () => {
    const d = this.active;
    if (!d) return;
    d.temporary = false;
    if (!d.dirty) d.dirty = true;
    return this.save(d, true);
  };
  mode = () => {
    const d = this.active;
    if (!d) {
      this.temporary = !this.temporary;
      this.notify();
      return;
    }
    if (d.work.rev || d.saving) {
      if (!confirm('原作保留在本机。另开一份仅在本页编辑的副本？')) return;
      const copy = this.add(derive(d.work, d.work.kind, d.work.range), true);
      copy.dirty = true;
      this.display(copy.work.kind, copy);
    } else {
      d.temporary = !d.temporary;
      this.notify();
      if (!d.temporary && d.dirty) void this.save(d, true);
    }
  };
  fork = (kind: Kind, range?: [number, number]) => {
    const d = this.active;
    if (!d) return;
    const next = this.add(derive(d.work, kind, range), d.temporary);
    if (kind !== d.work.kind) {
      if (!d.work.rev && !d.dirty) {
        next.work.parent = undefined;
        next.work.parentRev = undefined;
      } else if (d.dirty) next.work.parentRev = d.work.rev + 1;
    }
    next.dirty = true;
    if (d.stale && kind === d.work.kind) {
      this.forget(d.work.id);
    }
    this.display(kind, next);
    void this.save(next);
  };
  private forget(id: string) {
    const old = this.opened.get(id);
    if (old) window.clearTimeout(old.timer);
    this.opened.delete(id);
    if (old && this.latest.get(old.work.kind) === id) this.latest.delete(old.work.kind);
  }
  discard = async (d: Draft) => {
    if (d.saving || !confirm('放弃本页修改？未保存的内容将丢失。')) return;
    const id = d.work.id;
    d.dirty = false;
    this.forget(id);
    if (d.stale) await this.open(id, true);
    else this.display('library', undefined, true);
    await this.refresh();
  };
  change = async (row: Summary, state: Summary['state'] | 'delete' | 'copy' | 'rename') => {
    const id = row.id,
      editing = this.opened.get(id);
    if (this.busy || editing?.saving) return this.message('正在写入作品，请稍后重试。');
    if (editing?.dirty && state !== 'copy')
      return this.message('请先打开此稿，保存或放弃本页修改。');
    this.busy = true;
    this.notify();
    try {
      const w = editing?.work || (await db.read(id));
      if (!w || w.rev !== row.rev) throw new db.Conflict();
      if (state === 'copy') {
        const d = this.add(derive(w, w.kind, w.range), !!editing?.temporary);
        d.dirty = true;
        this.display(w.kind, d);
        await this.save(d);
        return;
      }
      if (state === 'delete') {
        const linked = this.rows.filter((v) => v.parent === id || v.dependencies?.includes(id));
        const count = linked.length;
        if (
          !confirm(
            '永久删除本稿？已有 ' +
              count +
              ' 份关联副本仍会保留各自的内容。' +
              linked.map((w) => w.name || w.title).join('、'),
          )
        )
          return;
        await db.commit([w], true);
      } else {
        const next = { ...w };
        if (state === 'rename') {
          const title = prompt('作品名称', w.name ?? w.title);
          if (!title?.trim()) return;
          if (w.kind === 'poster' || w.kind === 'card') next.name = title.trim();
          else next.title = title.trim();
          next.updated = Date.now();
          next.legacy = false;
        } else next.state = state;
        await db.commit([next]);
      }
      this.forget(id);
      this.channel?.postMessage(1);
      await this.refresh();
    } catch {
      this.message('操作失败，可能有新版或存储不足。请刷新作品库后重试。');
      await this.refresh();
    } finally {
      this.busy = false;
      this.notify();
    }
  };
  backup = async (row?: Summary) => {
    try {
      let one: Work | undefined;
      if (row) {
        const w = this.opened.get(row.id)?.work || (await db.read(row.id));
        if (!w) throw Error('作品不存在');
        one = w;
      } else {
        if (
          !confirm(
            '完整备份含本机保存的私人正文、来源、归档和废纸篓，不含仅本页和未保存的修改。请妥善保管。',
          )
        )
          return;
        await Promise.all([...this.opened.values()].map((d) => this.save(d)));
      }
      const { items, files } = await db.collect(one);
      fileText('studio-' + Date.now() + '.json', await pack(items, files));
      this.message('已生成 ' + items.length + ' 份作品、' + files.length + ' 份素材的备份。');
    } catch (e) {
      this.message(e instanceof Error ? e.message : '备份失败，请重试');
    }
  };
  restore = async (file: File) => {
    if (this.busy) return;
    this.busy = true;
    this.notify();
    try {
      if (file.size > limit) throw Error();
      const { items, attachments } = await restoreArchive(await file.text());
      const identical = items.filter((w) =>
        this.rows.some((r) => (r.name ?? r.title) === (w.name ?? w.title) && r.kind === w.kind),
      ).length;
      if (
        !confirm(
          '载入 ' +
            items.length +
            ' 份作品和 ' +
            attachments.length +
            ' 份素材，其中同名 ' +
            identical +
            ' 份。将全部另存，保留归档和废纸篓状态，继续吗？',
        )
      )
        return;
      await db.commit(items, false, undefined, attachments);
      this.channel?.postMessage(1);
      await this.refresh();
      this.message('已导入 ' + items.length + ' 份独立作品。');
    } catch {
      this.message('恢复失败，请检查备份格式、版本、文件大小（64 MiB）与本机空间。原库未被替换。');
    } finally {
      this.busy = false;
      this.notify();
    }
  };
  importOld = async () => {
    if (this.busy) return;
    this.busy = true;
    this.notify();
    try {
      const n = await migrate(this.legacy);
      this.legacy = legacyDrafts();
      this.channel?.postMessage(1);
      await this.refresh();
      this.message(
        '已核对迁入 ' +
          n +
          ' 份。' +
          (this.legacy.length ? '损坏或有变动的旧稿仍保留，请下载原始备份。' : ''),
      );
    } catch {
      this.message('迁移未完成，请保留原始备份后重试。');
    } finally {
      this.busy = false;
      this.notify();
    }
  };
}
