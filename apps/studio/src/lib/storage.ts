import { checkWork, summary, type Work, type Summary } from './works';
import { checkMaterial, type Attachment, type Material } from './material';
// Note: see .agents/notes/implemented/2026-12-30-studio-workspace.md
// Note: see .agents/notes/implemented/2026-12-30-studio-books.md
const stores = ['works', 'index', 'imports', 'materials', 'pictures'];
export class Conflict extends Error {}
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('newmaybe.studio', 2);
    let blocked = false;
    req.onerror = () => reject(req.error);
    req.onblocked = () => {
      blocked = true;
      reject(Error('请关闭其他旧版工坊页面后重试'));
    };
    req.onupgradeneeded = () => {
      for (const s of stores)
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      if (blocked) req.result.close();
      else resolve(req.result);
    };
  });
}
async function transact<T>(
  names: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await open();
  try {
    const tx = db.transaction(names, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || Error('未写入'));
    });
    try {
      const [data] = await Promise.all([fn(tx), done]);
      return data;
    } catch (e) {
      try {
        tx.abort();
      } catch {
        /* Already aborted. */
      }
      throw e;
    }
  } finally {
    db.close();
  }
}
function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((ok, fail) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
export const list = () =>
  transact(
    ['index'],
    'readonly',
    async (tx) => (await request(tx.objectStore('index').getAll())) as Summary[],
  );
export const read = (id: string) =>
  transact(['works'], 'readonly', async (tx) => {
    const value = await request(tx.objectStore('works').get(id));
    return value === undefined || value === null ? undefined : checkWork(value);
  });
export const materials = () =>
  transact(
    ['materials'],
    'readonly',
    async (tx) => (await request(tx.objectStore('materials').getAll())) as Material[],
  );
export const picture = (id: string) =>
  transact(
    ['pictures'],
    'readonly',
    async (tx) => (await request(tx.objectStore('pictures').get(id))) as Blob | undefined,
  );

export const collect = (one?: Work) =>
  transact(stores, 'readonly', async (tx) => {
    const items = one
      ? [one]
      : (await request(tx.objectStore('works').getAll())).filter((w) => w !== null).map(checkWork);
    const meta: Material[] = (await request(tx.objectStore('materials').getAll())).filter(
      (m) => !one || one.image === m.id,
    );
    const files: Attachment[] = [];
    for (const m of meta)
      files.push({
        meta: m,
        blob: m.kind === '图片' ? await request(tx.objectStore('pictures').get(m.id)) : undefined,
      });
    return { items, files };
  });
export const removeMaterial = (id: string) =>
  transact(['index', 'materials', 'pictures'], 'readwrite', async (tx) => {
    if ((await request(tx.objectStore('index').getAll())).some((r) => r.image === id))
      throw Error('仍有作品使用这张图片，请先替换或解除引用。');
    tx.objectStore('materials').delete(id);
    tx.objectStore('pictures').delete(id);
  });

// Revision checks, tombstones and both sides of the summary/body pair are one atomic operation.
// A migration receipt contains a digest and an ID, never another copy of the draft.
export function commit(
  items: Work[],
  remove = false,
  receipts?: string[],
  files: Attachment[] = [],
) {
  return transact(stores, 'readwrite', async (tx) => {
    const data = tx.objectStore('works'),
      index = tx.objectStore('index'),
      imports = tx.objectStore('imports');
    const ids: string[] = [];
    for (const { meta, blob } of files) {
      checkMaterial(meta);
      if ((meta.kind === '图片') !== !!blob) throw Error('缺少图片');
      tx.objectStore('materials').add(meta, meta.id);
      if (blob) tx.objectStore('pictures').add(blob, meta.id);
    }
    for (const [i, w] of items.entries()) {
      const key = receipts?.[i];
      if (key) {
        const prior = await request(imports.get(key));
        if (prior) {
          ids.push(prior);
          continue;
        }
      }
      const old = await request(data.get(w.id));
      if (old === null || (old === undefined ? 0 : old.rev) !== w.rev) throw new Conflict();
      if (remove) {
        data.put(null, w.id);
        index.delete(w.id);
      } else {
        const next = checkWork({ ...w, rev: w.rev + 1 });
        if (next.image && !(await request(tx.objectStore('pictures').getKey(next.image))))
          throw Error('缺少封面图片');
        data.put(next, w.id);
        index.put(summary(next), w.id);
      }
      if (key) imports.put(w.id, key);
      ids.push(w.id);
    }
    return ids;
  });
}
