import { ArrowUpRight, PenLine } from 'lucide-react';
import { TOPICS } from '../data/topics';
import type { Manuscript } from '../types';
import { featuredCatalog } from '../lib/featured';

const statusNames: Record<Manuscript['status'], string> = {
  draft: '草稿',
  pending: '待审核',
  changes_requested: '需修改',
  published: '已发布',
  withdrawn: '已撤回',
};

interface ManuscriptCardProps {
  item: Manuscript;
  admin: boolean;
  busy: boolean;
  onEdit: (id: string) => void;
  onInspect: (id: string) => void;
  onCancel: (item: Manuscript) => void;
  onWithdraw: (item: Manuscript) => void;
  onRemove: (item: Manuscript) => void;
}

export default function ManuscriptCard({
  item,
  admin,
  busy,
  onEdit,
  onInspect,
  onCancel,
  onWithdraw,
  onRemove,
}: ManuscriptCardProps) {
  return (
    <article className="author-card">
      <div className="author-card-heading">
        <span className={`author-status author-status-${item.status}`}>
          <span aria-hidden="true" />
          {statusNames[item.status]}
        </span>
        {item.isPublic && item.status !== 'published' && (
          <span className="author-card-public">旧版本仍公开</span>
        )}
        <span className="author-card-topic">
          {TOPICS.find((topic) => topic.id === item.draft.topicId)?.name || '随笔'}
        </span>
      </div>
      <h3>{item.draft.title || '未题名文稿'}</h3>
      <p className="author-card-meta">
        {admin ? `${item.author} · ` : ''}更新于{' '}
        {new Date(item.updatedAt * 1000).toLocaleString('zh-CN')}
      </p>
      {item.publishedRevision !== null && (
        <p className="author-card-meta">最近发布定稿：v{item.publishedRevision}</p>
      )}
      {item.reviewNote && (
        <p className="author-review-note">
          <span>修改意见</span>
          {item.reviewNote}
        </p>
      )}
      {featuredCatalog.issues
        .filter((issue) => issue.articleId === item.id)
        .map((issue) => (
          <p key={issue.slug} className="author-featured-note">
            入选第 {issue.number} 期 · 定稿 {issue.articleRevision}
          </p>
        ))}
      <div className="author-actions">
        {!admin && item.status !== 'pending' && (
          <button className="author-button-edit" disabled={busy} onClick={() => onEdit(item.id)}>
            <PenLine size={14} aria-hidden="true" />
            继续编辑
          </button>
        )}
        <button disabled={busy} onClick={() => onInspect(item.id)}>
          {admin ? '审阅全文' : '版本与预览'}
        </button>
        {!admin && item.status === 'pending' && (
          <button disabled={busy} onClick={() => onCancel(item)}>
            撤回审核
          </button>
        )}
        {item.isPublic && (
          <>
            <a href={`/articles/${item.id}`}>
              查看公开版本 <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <button
              className="author-button-danger"
              disabled={busy}
              onClick={() => onWithdraw(item)}
            >
              撤回公开文章
            </button>
          </>
        )}
        {!admin && item.publishedRevision === null && item.status !== 'pending' && (
          <button className="author-button-danger" disabled={busy} onClick={() => onRemove(item)}>
            删除草稿
          </button>
        )}
      </div>
    </article>
  );
}
