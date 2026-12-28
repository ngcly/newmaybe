import type { Manuscript, ManuscriptDraft, ManuscriptRevision } from '../types';

interface ManuscriptRecoveryPanelProps {
  recovery: { manuscript: Manuscript; draft: ManuscriptDraft };
  onUseLocal: () => void;
  onUseCloud: () => void;
  onDismiss: () => void;
}

export function ManuscriptRecoveryPanel({
  recovery,
  onUseLocal,
  onUseCloud,
  onDismiss,
}: ManuscriptRecoveryPanelProps) {
  return (
    <section className="author-panel" aria-label="恢复本地备份">
      <p className="author-kicker">文字不散 · 继续未完成的篇章</p>
      <h2>发现尚未同步的本地文字</h2>
      <p>本地备份与云端版本不同。请展开核对后选择要继续编辑的版本。</p>
      <details>
        <summary>查看本地备份</summary>
        <h3>{recovery.draft.title}</h3>
        <pre>{recovery.draft.content}</pre>
      </details>
      <details>
        <summary>查看云端版本</summary>
        <h3>{recovery.manuscript.draft.title}</h3>
        <pre>{recovery.manuscript.draft.content}</pre>
      </details>
      <div className="author-actions">
        <button className="author-button-primary" onClick={onUseLocal}>
          继续本地文字
        </button>
        <button onClick={onUseCloud}>使用云端版本</button>
        <button onClick={onDismiss}>暂不处理</button>
      </div>
    </section>
  );
}

interface ManuscriptDetailPanelProps {
  detail: Manuscript;
  revisions: ManuscriptRevision[];
  admin: boolean;
  busy: boolean;
  note: string;
  onNoteChange: (value: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onClose: () => void;
}

export function ManuscriptDetailPanel({
  detail,
  revisions,
  admin,
  busy,
  note,
  onNoteChange,
  onApprove,
  onReject,
  onClose,
}: ManuscriptDetailPanelProps) {
  return (
    <section className="author-panel" aria-label="文稿审阅">
      <p className="author-kicker">{admin ? '审阅来稿' : '文稿档案'} / 版本与文字</p>
      <div className="author-toolbar">
        <h2>{detail.draft.title || '未题名文稿'}</h2>
        <button onClick={onClose}>关闭预览</button>
      </div>
      <p className="author-panel-meta">
        {detail.author} · 版本 {detail.version}
      </p>
      <pre className="author-manuscript-body">{detail.draft.content}</pre>
      {admin && detail.status === 'pending' && (
        <form
          className="author-review-form"
          onSubmit={(event) => {
            event.preventDefault();
            onApprove();
          }}
        >
          <label>
            审核意见
            <textarea
              maxLength={1000}
              rows={4}
              placeholder="写下具体、温和的修改建议，让反馈成为下一稿的起点。"
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
            />
          </label>
          <div className="author-actions">
            <button className="author-button-primary" disabled={busy}>
              审核通过并发布
            </button>
            <button type="button" disabled={busy || !note.trim()} onClick={onReject}>
              退回修改
            </button>
          </div>
        </form>
      )}
      <h3 className="author-revision-heading">最近 30 次投稿记录</h3>
      {revisions.length === 0 ? (
        <p>尚未提交过审核。</p>
      ) : (
        revisions.map((revision) => (
          <details key={revision.version}>
            <summary>
              版本 {revision.version} ·{' '}
              {
                {
                  pending: '待审核',
                  approved: '已通过',
                  rejected: '已退回',
                  cancelled: '已撤回',
                }[revision.state]
              }
            </summary>
            <p>{revision.note}</p>
            <h4>{revision.draft.title}</h4>
            <pre>{revision.draft.content}</pre>
          </details>
        ))
      )}
    </section>
  );
}
