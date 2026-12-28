import { ArrowUpRight, BookOpen, Feather, RefreshCw } from 'lucide-react';
import type { FeedFilter, Topic } from '../types';

interface ClubFeedEmptyProps {
  feedLoading: boolean;
  feedOffline: boolean;
  activeTopic: Topic | undefined;
  searching: boolean;
  feedFilter: FeedFilter;
  hasFilters: boolean;
  onRetry: () => void;
  onResetFilters: () => void;
}

export default function ClubFeedEmpty({
  feedLoading,
  feedOffline,
  activeTopic,
  searching,
  feedFilter,
  hasFilters,
  onRetry,
  onResetFilters,
}: ClubFeedEmptyProps) {
  if (feedLoading) {
    return (
      <div className="club-loading" role="status">
        <span className="club-loading-label">
          <BookOpen aria-hidden="true" />
          正在加载篇章…
        </span>
        {[0, 1, 2].map((item) => (
          <div key={item} className="club-skeleton" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
    );
  }

  if (feedOffline) {
    return (
      <div className="club-empty" role="status">
        <BookOpen aria-hidden="true" />
        <h3>篇章暂时未能送达</h3>
        <p>
          暂时无法连接雅集，请稍后重试。
          <br />
          也可以先翻阅本期特刊，读一段慢时光。
        </p>
        <button className="club-outline-button" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          重新加载
        </button>
      </div>
    );
  }

  if (activeTopic && !searching && feedFilter !== 'series') {
    return (
      <div className="club-empty club-empty--invite">
        <Feather aria-hidden="true" />
        <h3>「{activeTopic.name}」还在等第一篇文字</h3>
        <p>{activeTopic.desc}</p>
        <div className="club-empty-actions">
          <a href="/me" className="club-text-link">
            写下第一篇 <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="club-empty">
      <Feather aria-hidden="true" />
      <h3>{hasFilters ? '未找到相关文稿' : '新的一页，静候落笔'}</h3>
      <p>
        {hasFilters
          ? '换一个关键词或专题，或许会遇见另一段共鸣。'
          : '每一篇用心写下的文字，都值得被认真读到。'}
      </p>
      <div className="club-empty-actions">
        {hasFilters && (
          <button className="club-outline-button" onClick={onResetFilters}>
            重置筛选
          </button>
        )}
        <a href="/me" className="club-text-link">
          即刻落笔投稿 <ArrowUpRight aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
