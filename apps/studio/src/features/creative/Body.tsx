import { useRef, useState } from 'react';
import type { Workspace } from '../../lib/workspace';
import { selectedText, validRange } from '../../lib/works';
import ReviseLink from '../../components/ReviseLink';
export default function Body({ studio: s, id }: { studio: Workspace; id: string }) {
  const w = s.active!.work,
    ref = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [input, setInput] = useState<string>();
  const picture = w.kind === 'poster' || w.kind === 'card';
  function mark() {
    const t = ref.current!,
      pair: [number, number] = [t.selectionStart, t.selectionEnd];
    if (!validRange(w.body, pair) || !w.body.slice(...pair).trim()) {
      s.message('请先在正文中划选一段完整文字。');
      t.focus();
      return;
    }
    s.edit({ range: pair });
    s.message('');
  }
  return (
    <>
      <label className="field">
        {picture ? '正文' : '原稿'}
        <textarea
          id={id}
          ref={ref}
          rows={picture ? 6 : 15}
          value={input ?? w.body}
          placeholder="写下或粘贴文字，保留诗行和空行…"
          onCompositionStart={() => {
            composing.current = true;
            setInput(w.body);
          }}
          onCompositionEnd={(e) => {
            composing.current = false;
            setInput(undefined);
            s.edit({ body: e.currentTarget.value });
          }}
          onChange={(e) =>
            composing.current ? setInput(e.target.value) : s.edit({ body: e.target.value })
          }
        />
      </label>
      <div className="actions text-actions">
        <button onClick={mark}>使用选段</button>
        {w.range && <button onClick={() => s.edit({ range: undefined })}>恢复全文</button>}
        <ReviseLink text={selectedText(w)} />
      </div>
      {w.range && (
        <div className="selection">
          <span>
            节选 · 第 {Array.from(w.body.slice(0, w.range[0])).length + 1} 至{' '}
            {Array.from(w.body.slice(0, w.range[1])).length} 字，改正文即取消选段
          </span>
          <p>{selectedText(w)}</p>
        </div>
      )}
    </>
  );
}
