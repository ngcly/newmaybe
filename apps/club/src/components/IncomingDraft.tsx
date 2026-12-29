import { useState, useEffect } from 'react';
export default function IncomingDraft({
  user,
  busy,
  onImport,
}: {
  user: boolean;
  busy: boolean;
  onImport: (content: string) => Promise<boolean>;
}) {
  const [incoming, setIncoming] = useState(() =>
    new URLSearchParams(location.hash.slice(1)).get('draft'),
  );
  useEffect(() => {
    if (incoming) history.replaceState(history.state, '', location.pathname);
  }, [incoming]);
  return (
    <>
      {' '}
      {incoming && (
        <section className="author-message">
          <p>收到一份待导入的草稿。{!user && '请先登录。'}只有确认导入后才会新建文稿。</p>
          <details>
            <summary>查看草稿</summary>
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{incoming}</p>
          </details>
          {user && (
            <button
              className="author-button-primary"
              disabled={busy}
              onClick={() =>
                void onImport(incoming).then((created) => {
                  if (created) setIncoming(null);
                })
              }
            >
              导入为新文稿
            </button>
          )}
          <button className="author-refresh" disabled={busy} onClick={() => setIncoming(null)}>
            忽略
          </button>
        </section>
      )}
    </>
  );
}
