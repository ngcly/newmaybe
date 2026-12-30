import type { Archive } from './workspace';
const name = 'newmaybe.graph.workspace';
const store = 'garden';
type RecordValue = { revision: number; data: Archive | null };
export class WorkspaceConflict extends Error {}
function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    let blocked = false;
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onerror = () => reject(req.error);
    req.onblocked = () => {
      blocked = true;
      reject(new Error('工作区被占用'));
    };
    req.onsuccess = () => {
      if (blocked) req.result.close();
      else resolve(req.result);
    };
  });
}
// The revision comparison and the write must run inside the same readwrite transaction.
// A cleared workspace retains a revision only so old tabs cannot resurrect personal data.
export async function transact(change?: {
  expected: number;
  data: Archive | null;
}): Promise<RecordValue> {
  const db = await connect();
  try {
    return await new Promise<RecordValue>((resolve, reject) => {
      const tx = db.transaction(store, change ? 'readwrite' : 'readonly');
      const table = tx.objectStore(store);
      const read = table.get('local');
      let row: RecordValue;
      let failure: unknown;
      tx.oncomplete = () => resolve(row);
      tx.onabort = () => reject(failure || tx.error || new Error('事务已取消'));
      read.onsuccess = () => {
        try {
          row = read.result === undefined ? { revision: 0, data: null } : read.result;
          if (!Number.isSafeInteger(row.revision) || row.revision < 0 || !('data' in row))
            throw new Error('版本不可用');
          if (!change) return;
          if (row.revision !== change.expected) throw new WorkspaceConflict();
          row = { revision: row.revision + 1, data: change.data };
          table.put(row, 'local');
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}
