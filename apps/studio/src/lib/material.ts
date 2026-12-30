import { initial, checkSetting, type Setting } from './book';
interface Common {
  id: string;
  name: string;
}
type Photo = Common & {
  kind: '图片';
  mime: string;
  width: number;
  height: number;
  size: number;
  digest: string;
};
export type Material =
  | Photo
  | (Common & { kind: '印章'; seal: string })
  | (Common & { kind: '版式'; settings: Setting; seal: string });
export interface Attachment {
  meta: Material;
  blob?: Blob;
}

const max = 8 * 1024 * 1024;
const types = ['image/png', 'image/jpeg', 'image/webp'];
export async function inspect(blob: Blob, name: string): Promise<Attachment> {
  if (!types.includes(blob.type) || blob.size > max || !blob.size)
    throw Error('请选择 8 MiB 内的 PNG、JPEG 或 WebP。');
  const bytes = await blob.arrayBuffer(),
    head = new Uint8Array(bytes);
  const mime =
    head[0] === 137 && head[1] === 80
      ? 'image/png'
      : head[0] === 255 && head[1] === 216
        ? 'image/jpeg'
        : String.fromCharCode(...head.slice(8, 12)) === 'WEBP'
          ? 'image/webp'
          : '';
  if (mime !== blob.type) throw Error('文件内容与图片类型不符');
  const img = await createImageBitmap(blob);
  const { width, height } = img;
  img.close();
  if (width * height > 16000000 || Math.max(width, height) > 8192)
    throw Error('图片请控制在 1600 万像素、最长边 8192 像素内。');
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  return {
    meta: {
      id: crypto.randomUUID(),
      kind: '图片',
      width,
      height,
      mime,
      digest,
      size: blob.size,
      name,
    },
    blob,
  };
}
export function checkMaterial(m: Material) {
  if (
    !m ||
    typeof m.id !== 'string' ||
    !m.id ||
    m.id.length > 128 ||
    typeof m.name !== 'string' ||
    !m.name.trim()
  )
    throw Error('素材名称无效');
  if (m.kind === '图片') {
    if (
      !types.includes(m.mime) ||
      !Number.isInteger(m.size) ||
      m.size > max ||
      !m.size ||
      !Number.isInteger(m.width) ||
      !Number.isInteger(m.height) ||
      typeof m.digest !== 'string'
    )
      throw Error('图片规格无效');
  } else if (
    !['印章', '版式'].includes(m.kind) ||
    typeof m.seal !== 'string' ||
    (m.kind === '版式' &&
      (!checkSetting(m.settings) ||
        Object.keys(m.settings).some((key) => !Object.hasOwn(initial, key))))
  )
    throw Error('素材规格无效');
}
export function dataUrl(blob: Blob) {
  return new Promise<string>((ok, fail) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result));
    reader.onerror = fail;
    reader.readAsDataURL(blob);
  });
}
export async function unpack(meta: Material, data?: string): Promise<Attachment> {
  checkMaterial(meta);
  if (meta.kind !== '图片') {
    if (data !== undefined) throw Error();
    return { meta };
  }
  const prefix = 'data:' + meta.mime + ';base64,';
  if (typeof data !== 'string' || !data.startsWith(prefix) || data.length > max * 1.4)
    throw Error();
  const bytes = Uint8Array.from(atob(data.slice(prefix.length)), (c) => c.charCodeAt(0));
  const { meta: m, blob } = await inspect(new Blob([bytes], { type: meta.mime }), meta.name);
  if (
    m.kind !== '图片' ||
    meta.digest !== m.digest ||
    meta.width !== m.width ||
    meta.height !== m.height ||
    meta.size !== m.size
  )
    throw Error();
  return { meta, blob };
}
