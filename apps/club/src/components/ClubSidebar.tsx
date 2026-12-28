import type { RefObject } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Feather } from 'lucide-react';
import { TOPICS } from '../data/topics';

const SIDEBAR_SERIES = 4;

interface ClubSidebarProps {
  sidebarFits: boolean;
  sidebarInner: RefObject<HTMLDivElement | null>;
  seriesList: { title: string; count: number; author: string }[];
  selectedTopicId: string | null;
  chipCount: (topicId: string) => number | null;
  onSelectSeries: (title: string) => void;
  onShowAllSeries: () => void;
  onShowAllTopics: () => void;
  onSelectTopic: (topicId: string) => void;
}

export default function ClubSidebar({
  sidebarFits,
  sidebarInner,
  seriesList,
  selectedTopicId,
  chipCount,
  onSelectSeries,
  onShowAllSeries,
  onShowAllTopics,
  onSelectTopic,
}: ClubSidebarProps) {
  return (
    <aside className="club-sidebar" aria-label="雅集导览">
      <div className={`club-sidebar-inner${sidebarFits ? ' is-sticky' : ''}`} ref={sidebarInner}>
        {seriesList.length > 0 && (
          <section className="club-sidebar-section">
            <h3 className="club-sidebar-title">把日子，写成一卷</h3>
            {seriesList.slice(0, SIDEBAR_SERIES).map((series) => (
              <button
                className="club-series-item"
                key={series.title}
                onClick={() => onSelectSeries(series.title)}
              >
                <BookOpen aria-hidden="true" />
                <span>
                  <strong>{series.title}</strong>
                  <small>
                    {series.author} · {series.count} 卷连载
                  </small>
                </span>
                <ArrowUpRight aria-hidden="true" />
              </button>
            ))}
            {seriesList.length > SIDEBAR_SERIES && (
              <button className="club-text-link" onClick={onShowAllSeries}>
                全部 {seriesList.length} 部连载 <ArrowRight aria-hidden="true" />
              </button>
            )}
          </section>
        )}
        <section className="club-sidebar-section club-sidebar-topics">
          <div className="club-sidebar-head">
            <h3 className="club-sidebar-title">推荐专题分类</h3>
            <button type="button" className="club-sidebar-more" onClick={onShowAllTopics}>
              全部专题 →
            </button>
          </div>
          <div className="club-sidebar-topic-list">
            {TOPICS.map((topic) => {
              const count = chipCount(topic.id);
              return (
                <button
                  type="button"
                  key={topic.id}
                  aria-pressed={selectedTopicId === topic.id}
                  className="club-sidebar-topic-item"
                  onClick={() => onSelectTopic(topic.id)}
                >
                  <span className="club-sidebar-topic-name">
                    <span aria-hidden="true">{topic.icon}</span>
                    <span>{topic.name}</span>
                  </span>
                  {count !== null && <span className="club-sidebar-topic-count">{count} 篇</span>}
                </button>
              );
            })}
          </div>
        </section>
        <section className="club-editor-note">
          <Feather aria-hidden="true" />
          <h3>留白之约</h3>
          <p>
            不必追赶热闹，
            <br />
            只需诚实地记录与表达。
          </p>
          <ul>
            <li>以原创文字，安放真实体验。</li>
            <li>让每一次回应，都温和而有分寸。</li>
            <li>慢笔深思，见字如晤。</li>
          </ul>
          <a href="/me" className="club-text-link">
            我要投稿至雅集 <ArrowUpRight aria-hidden="true" />
          </a>
        </section>
      </div>
    </aside>
  );
}
