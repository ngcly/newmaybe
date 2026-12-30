import { dataUrl, unpack, type Material, type Attachment } from './material';
import { checkWork, type Work } from './works';
import { migrateArchive } from './migrate';
export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function fileText(name: string, value: string) {
  download(new Blob([value], { type: 'text/plain;charset=utf-8' }), name);
}
export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return '已复制';
  } catch {
    return '复制失败，请手动选择文字';
  }
}

type Packed = { meta: Material; data?: string };
export const limit = 64 * 1024 * 1024;
export function archive(items: Work[], files: Packed[] = []) {
  if (!items.length && !files.length) throw Error('还没有可以备份的作品');
  const images = new Set(
    files.filter((f) => f.meta.kind === '图片' && f.data).map((f) => f.meta.id),
  );
  if (items.some((w) => w.image && !images.has(w.image))) throw Error('备份缺少关联图片');
  const file = JSON.stringify({
    format: 'newmaybe.studio',
    version: 2,
    items: items.map(checkWork),
    files,
    counts: [items.length, files.length],
  });
  if (new Blob([file]).size > limit) throw Error('超过 64 MiB，请分作品备份');
  return file;
}
export async function pack(items: Work[], attachments: Attachment[]) {
  const files: Packed[] = [];
  let bytes = 0;
  for (const { meta, blob } of attachments) {
    if (meta.kind === '图片' && !blob) throw Error('备份缺少图片');
    bytes += blob?.size || 0;
    if ((bytes * 4) / 3 > limit) throw Error('超过 64 MiB，请分作品备份');
    files.push({ meta, data: blob ? await dataUrl(blob) : undefined });
  }
  return archive(items, files);
}
function decode(file: string) {
  const data = migrateArchive(file);
  if (data?.format !== 'newmaybe.studio' || !Array.isArray(data.items)) throw Error('备份格式不符');
  if (
    data.version !== 2 ||
    !Array.isArray(data.files) ||
    data.counts?.[0] !== data.items.length ||
    data.counts?.[1] !== data.files.length ||
    (!data.items.length && !data.files.length)
  )
    throw Error('备份清单不完整');
  const items: Work[] = data.items.map(checkWork);
  const files: Packed[] = data.files;
  const ids = new Map(items.map((w) => [w.id, crypto.randomUUID()]));
  const assets = new Map(files.map((f) => [f.meta.id, crypto.randomUUID()]));
  if (ids.size !== items.length || assets.size !== files.length) throw Error('重复编号');
  const works = items.map((w): Work => {
    if (w.image && !assets.has(w.image)) throw Error('缺少关联图片');
    if (w.book)
      w.book.items = w.book.items.map((i) => {
        const workId = i.workId ? ids.get(i.workId) : undefined;
        return {
          ...i,
          workId,
          revision: workId
            ? items.find((w) => w.id === i.workId)?.rev === i.revision
              ? 1
              : 0
            : undefined,
        };
      });
    return {
      ...w,
      id: ids.get(w.id)!,
      image: w.image ? assets.get(w.image) : undefined,
      parent: w.parent ? ids.get(w.parent) : undefined,
      rev: 0,
    };
  });
  return { works, files, assets };
}
export function readArchive(file: string) {
  const data = decode(file);
  if (data.files.length) throw Error('需核验素材');
  return data.works;
}
export async function restoreArchive(file: string) {
  const { works, files, assets } = decode(file);
  const attachments: Attachment[] = [];
  for (const { meta, data } of files) {
    const asset = await unpack(meta, data);
    asset.meta = { ...asset.meta, id: assets.get(meta.id)! };
    attachments.push(asset);
  }
  const photos = new Set(attachments.filter((a) => a.blob).map((a) => a.meta.id));
  if (works.some((w) => w.image && !photos.has(w.image))) throw Error('图片与清单不符');
  return { items: works, attachments };
}
