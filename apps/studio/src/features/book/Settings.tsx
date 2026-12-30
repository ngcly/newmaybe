import { papers, type Book } from '../../lib/book';
import type { Workspace } from '../../lib/workspace';
import { Swatches } from '../materials/Materials';

export default function Settings({
  studio: s,
  patch,
}: {
  studio: Workspace;
  patch: (v: Partial<Book>) => void;
}) {
  const w = s.active!.work,
    b = w.book!;
  return (
    <div className="stack">
      <h2>封面与内页</h2>
      {(
        [
          ['title', '书名'],
          ['subtitle', '题签'],
          ['author', '编者署名'],
          ['stamp', '印文'],
        ] as const
      ).map(([k, t]) => (
        <label className="field" key={k}>
          {t}
          <input value={w[k]} onChange={(e) => s.edit({ [k]: e.target.value })} />
        </label>
      ))}
      <Swatches studio={s} />
      <label className="field">
        纸色
        <select value={b.paper} onChange={(e) => patch({ paper: e.target.value as Book['paper'] })}>
          {papers.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {(
        [
          ['vertical', '书名竖排'],
          ['rain', '雨纹封面'],
          ['indent', '散文首行缩进'],
        ] as const
      ).map(([k, t]) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={b[k]}
            onChange={(e) => patch({ [k]: e.target.checked })}
          />
          {t}
        </label>
      ))}
      {(
        [
          ['font', '全书字号', [14, 16, 18]],
          ['leading', '行距', [1.5, 1.75, 2]],
          ['spacing', '段间距', [0, 0.45, 1]],
        ] as const
      ).map(([k, t, list]) => (
        <label className="field" key={k}>
          {t}
          <select value={b[k]} onChange={(e) => patch({ [k]: +e.target.value })}>
            {list.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      ))}
      <label className="field">
        编者按
        <textarea rows={4} value={b.note} onChange={(e) => patch({ note: e.target.value })} />
      </label>
      <label>
        <input
          type="checkbox"
          checked={b.credits}
          onChange={(e) => patch({ credits: e.target.checked })}
        />
        文字来处
      </label>
      <label>
        <input
          type="checkbox"
          checked={b.writing}
          onChange={(e) => patch({ writing: e.target.checked })}
        />
        手写页
      </label>
      {b.writing && (
        <label className="field">
          手写页引句
          <input value={b.prompt} onChange={(e) => patch({ prompt: e.target.value })} />
        </label>
      )}
      <label className="field">
        封底文字
        <input value={b.back} onChange={(e) => patch({ back: e.target.value })} />
      </label>
    </div>
  );
}
