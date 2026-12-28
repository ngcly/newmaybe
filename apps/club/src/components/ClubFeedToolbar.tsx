import type { RefObject } from 'react';
import { BookOpen, Clock, Search, Sparkles, X } from 'lucide-react';
import { TOPICS } from '../data/topics';
import type { FeedFilter, Topic } from '../types';

interface ClubFeedToolbarProps {
  feedToolbar: RefObject<HTMLDivElement | null>;
  topicChips: RefObject<HTMLDivElement | null>;
  filterSummary: RefObject<HTMLDivElement | null>;
  feedFilter: FeedFilter;
  seriesCount: number | null;
  shownTotal: number | null;
  selectedTopicId: string | null;
  activeTopic: Topic | undefined;
  searching: boolean;
  countsReady: boolean;
  nextOffset: number | null;
  displayedCount: number;
  feedLoading: boolean;
  feedOffline: boolean;
  trimmedQuery: string;
  chipCount: (topicId: string) => number | null;
  onSelectFilter: (filter: FeedFilter) => void;
  onSelectTopic: (topicId: string | null) => void;
  onClearSearch: () => void;
}

export default function ClubFeedToolbar({
  feedToolbar,
  topicChips,
  filterSummary,
  feedFilter,
  seriesCount,
  shownTotal,
  selectedTopicId,
  activeTopic,
  searching,
  countsReady,
  nextOffset,
  displayedCount,
  feedLoading,
  feedOffline,
  trimmedQuery,
  chipCount,
  onSelectFilter,
  onSelectTopic,
  onClearSearch,
}: ClubFeedToolbarProps) {
  return (
    <>
      <div className="club-feed-toolbar" ref={feedToolbar}>
        <div className="club-feed-tabs" role="group" aria-label="篇章排序">
          {(
            [
              { value: 'featured', label: '卷首精选', Icon: Sparkles },
              { value: 'latest', label: '最新录入', Icon: Clock },
              { value: 'series', label: '专栏连载', Icon: BookOpen },
            ] as const
          ).map(({ value, label, Icon }) => (
            <button
              key={value}
              aria-pressed={feedFilter === value}
              onClick={() => onSelectFilter(value)}
            >
              <Icon aria-hidden="true" />
              {label}
              {value === 'series' && seriesCount ? (
                <span className="club-tab-count">
                  {seriesCount}
                  <span className="sr-only"> 部</span>
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {shownTotal !== null && <span className="club-feed-total">共 {shownTotal} 篇文字</span>}
      </div>
      <div className="club-topic-filters" role="group" aria-label="按专题筛选" ref={topicChips}>
        <button onClick={() => onSelectTopic(null)} aria-pressed={selectedTopicId === null}>
          全部专题
          {shownTotal !== null ? <span aria-hidden="true">({shownTotal})</span> : null}
        </button>
        {TOPICS.map((topic) => {
          const count = chipCount(topic.id);
          return (
            <button
              key={topic.id}
              onClick={() => onSelectTopic(topic.id)}
              onFocus={(event) =>
                event.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
              }
              aria-pressed={selectedTopicId === topic.id}
              aria-label={
                count
                  ? `${topic.name}，${count} 篇`
                  : count === 0
                    ? `${topic.name}，暂无文章`
                    : topic.name
              }
            >
              <span className="club-topic-chip-icon" aria-hidden="true">
                {topic.icon}
              </span>
              {topic.name}
              {count !== null ? <span aria-hidden="true">({count})</span> : null}
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {activeTopic && !searching && countsReady
          ? `${activeTopic.name}，${nextOffset === null ? displayedCount : (chipCount(activeTopic.id) ?? displayedCount)} 篇`
          : ''}
      </p>
      {searching && (
        <div className="club-filter-summary" role="status" ref={filterSummary}>
          <Search aria-hidden="true" />
          <span>
            {activeTopic ? `${activeTopic.name} · ` : ''}
            {`包含“${trimmedQuery}”的篇章`}
            {!feedLoading && !feedOffline && nextOffset === null
              ? ` · 共 ${displayedCount} 篇`
              : ''}
          </span>
          <button className="club-text-link" onClick={onClearSearch}>
            清空搜索
            <X aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
