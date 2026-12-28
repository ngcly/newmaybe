import { TOPICS } from '../data/topics';
import TopicCard from './TopicCard';

interface ClubTopicsViewProps {
  selectedTopicId: string | null;
  topicCount: (topicId: string) => number;
  onSelectTopic: (topicId: string) => void;
}

export default function ClubTopicsView({
  selectedTopicId,
  topicCount,
  onSelectTopic,
}: ClubTopicsViewProps) {
  return (
    <div className="club-container club-collections">
      <div className="club-collection-intro">
        <p className="club-collection-eyebrow" lang="en">
          Featured Collections
        </p>
        <h1>
          专题文集 <span>· 卷册分类</span>
        </h1>
        <p>按不同情境与意象收录的文友篇章，点击任意专题即可进入文集精选。</p>
      </div>
      <div className="club-topic-grid">
        {TOPICS.map((topic) => (
          <TopicCard
            key={topic.id}
            topic={{ ...topic, articleCount: topicCount(topic.id) }}
            isSelected={selectedTopicId === topic.id}
            onSelect={onSelectTopic}
          />
        ))}
      </div>
      <p className="club-collection-colophon">五个专题，无数种看见世界的方式。</p>
    </div>
  );
}
