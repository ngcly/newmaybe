import { useState } from 'react';
import type { Workspace } from '../../lib/workspace';
import { displayName } from '../../lib/works';
import { inspect, type Material } from '../../lib/material';
import { usePhoto } from './photo';
import { initial, type Setting } from '../../lib/book';

type Props = { studio: Workspace };
function Thumb({ m }: { m: Material }) {
  const image = usePhoto(m.kind === '图片' ? m.id : undefined);
  return m.kind === '图片' ? (
    <>
      {image && <img width="84" height="84" alt={m.name} src={image.src} />}
      <small>
        {m.width} × {m.height}
      </small>
    </>
  ) : (
    <span>{m.kind === '印章' ? m.seal : m.settings.paper + ' · ' + m.settings.font + ' px'}</span>
  );
}
function note(e: unknown) {
  return e instanceof Error ? e.message : '操作失败，请检查本机空间。';
}
function Upload({ studio: s, apply = false }: Props & { apply?: boolean }) {
  const [pending, wait] = useState(false);
  return (
    <label className="field">
      {pending ? '正在核对图片…' : apply ? '添加并使用本机图片' : '导入图片 · PNG、JPEG、WebP'}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={pending}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const active = s.active;
          if (
            active?.temporary &&
            !confirm('仅将图片单独存入本机素材库，作品仍只在本页使用。继续吗？')
          )
            return;
          wait(true);
          try {
            const asset = await inspect(file, file.name);
            await s.material(asset);
            if (apply && s.active === active) s.edit({ image: asset.meta.id });
            s.message('已添加到本机素材库。');
          } catch (err) {
            s.message(note(err));
          } finally {
            wait(false);
          }
        }}
      />
    </label>
  );
}
function save(s: Workspace, meta: Material) {
  void s
    .material({ meta })
    .then(() => s.message('已保存到本机素材库。'))
    .catch((err) => s.message(note(err)));
}
export function Swatches({ studio: s }: Props) {
  const w = s.active!.work,
    b = w.book;
  const choices = s.materials.filter(
    (m) =>
      m.kind === '图片' || (m.kind === '印章' && w.kind !== 'card') || (m.kind === '版式' && b),
  );
  return (
    <details className="palette">
      <summary>我的素材{w.image ? ' · 已使用图片' : ''}</summary>
      <div className="stack">
        <Upload studio={s} apply />
        <small>仅存于此浏览器。更换图片会保留旧文件。单张最多 8 MiB、1600 万像素。</small>
        {choices.map((m) => (
          <button
            key={m.id}
            aria-pressed={m.id === w.image}
            onClick={() => {
              if (m.kind === '图片') s.edit({ image: m.id });
              else if (m.kind === '印章') s.edit({ stamp: m.seal });
              else if (b) s.edit({ stamp: m.seal, book: { ...b, ...m.settings } });
            }}
          >
            {m.kind} · {m.name}
          </button>
        ))}
        <div className="actions">
          {w.image && <button onClick={() => s.edit({ image: undefined })}>移除图片</button>}
          {b && (
            <button
              onClick={() => {
                const name = prompt(
                  '保存纸色、题签、印章和内文排版，不包含图片、署名和正文。版式名称',
                )?.trim();
                if (!name) return;
                const settings = Object.fromEntries(
                  Object.keys(initial).map((k) => [k, b[k as keyof Setting]]),
                ) as Setting;
                save(s, { kind: '版式', id: crypto.randomUUID(), name, seal: w.stamp, settings });
              }}
            >
              存为版式
            </button>
          )}
          {w.stamp && (
            <button
              onClick={() =>
                save(s, { kind: '印章', id: crypto.randomUUID(), name: w.stamp, seal: w.stamp })
              }
            >
              存为印章
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
export default function Materials({ studio: s }: Props) {
  return (
    <section className="library stack">
      <div className="section-head">
        <h1>我的素材</h1>
        <button
          onClick={() => {
            const seal = prompt('印文，建议一至四字')?.trim();
            if (seal) save(s, { kind: '印章', seal, id: crypto.randomUUID(), name: seal });
          }}
        >
          ＋ 新印章
        </button>
      </div>
      <Upload studio={s} />
      <small>
        仅保存在本机，可在文集封面和图稿里选用。印章和版式应用后独立复制。图片保留原文件，完整备份包含素材。
      </small>
      <ul className="rows">
        {s.materials.map((m) => {
          const used = s.rows.filter((r) => r.image === m.id);
          return (
            <li key={m.id} className="work-row">
              <span className="muted">{m.kind}</span>
              <div>
                {m.name}
                <Thumb m={m} />
              </div>
              <div className="actions">
                {used.map((r) => (
                  <button key={r.id} disabled={r.state === 'trashed'} onClick={() => s.open(r.id)}>
                    {displayName(r)}
                    {r.state === 'trashed' ? '（废纸篓）' : ''}
                  </button>
                ))}
              </div>
              <button onClick={() => s.material(m.id).catch((e) => s.message(note(e)))}>
                删除
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
