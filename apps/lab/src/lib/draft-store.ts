// Note: see .agents/notes/implemented/2026-12-30-lab.md
export interface Sheet {
  body: string;
  caret: number;
  scroll: number;
}
export interface Draft extends Sheet {
  revision: number;
  updated: number;
  receipt?: string;
  recovery?: Sheet;
}
export function sheet(body = ''): Sheet {
  return { body, caret: body.length, scroll: 0 };
}
function unpack(raw: Draft | undefined): Draft {
  if (raw === undefined) return { ...sheet(), revision: 0, updated: 0 };
  const valid = (s: Sheet) =>
    s &&
    typeof s.body === 'string' &&
    Number.isSafeInteger(s.caret) &&
    s.caret >= 0 &&
    s.caret <= s.body.length &&
    Number.isFinite(s.scroll) &&
    s.scroll >= 0;
  if (
    !valid(raw) ||
    !Number.isSafeInteger(raw.revision) ||
    raw.revision < 0 ||
    !Number.isFinite(raw.updated) ||
    (raw.recovery !== undefined && !valid(raw.recovery))
  )
    throw Error('稿件记录损坏');
  return raw;
}
type Change = {
  expected: number;
  value: Sheet;
  resolve?: boolean;
  receipt?: string;
  positionOnly?: boolean;
};
export function compare(current: Draft, change: Change) {
  const { expected, value, resolve, receipt, positionOnly } = change;
  if (positionOnly) {
    if (current.revision !== expected || current.body !== value.body) return { row: current };
    return { row: { ...current, ...value } };
  }
  if (current.revision !== expected || (!resolve && current.recovery)) {
    // Never replace an earlier recovery copy with a third tab's changes.
    return {
      conflict: true,
      row:
        current.recovery || receipt
          ? current
          : { ...current, recovery: value, revision: current.revision + 1 },
    };
  }
  return {
    row: {
      ...value,
      updated: Date.now(),
      revision: current.revision + 1,
      receipt: receipt ?? current.receipt,
    },
  };
}
function connect() {
  return new Promise<IDBDatabase>((ok, fail) => {
    const open = indexedDB.open('newmaybe.lab', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('writer');
    open.onerror = () => fail(open.error);
    open.onblocked = () => fail(Error('请先关闭旧页面'));
    open.onsuccess = () => ok(open.result);
  });
}
export async function draft(change?: Change) {
  const db = await connect();
  try {
    return await new Promise<{ row: Draft; conflict?: boolean }>((ok, fail) => {
      const tx = db.transaction('writer', change ? 'readwrite' : 'readonly');
      const table = tx.objectStore('writer');
      const read = table.get('current');
      let result: { row: Draft; conflict?: boolean };
      let failure: unknown;
      tx.oncomplete = () => ok(result);
      tx.onabort = () => fail(failure || tx.error || Error('写入失败'));
      read.onsuccess = () => {
        try {
          const row = unpack(read.result);
          result = change ? compare(row, change) : { row };
          if (change && result.row !== row) table.put(result.row, 'current');
        } catch (e) {
          failure = e;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}
