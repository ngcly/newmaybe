import type { Topic } from '../types';

interface TopicCardProps {
  topic: Topic;
  isSelected?: boolean;
  onSelect: (topicId: string) => void;
}

export default function TopicCard({ topic, isSelected, onSelect }: TopicCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(topic.id)}
      aria-pressed={isSelected}
      className="club-topic-card"
    >
      <div className="club-topic-card-body">
        <div className="club-topic-card-top">
          <span className="club-topic-icon" aria-hidden="true">
            {topic.icon}
          </span>
          <span className="club-topic-count">{topic.articleCount} 篇</span>
        </div>
        <h2>{topic.name}</h2>
        <p>{topic.desc}</p>
      </div>
      <div className="club-topic-card-footer">
        <span>探索专题</span>
        <span className="club-topic-arrow" aria-hidden="true">
          →
        </span>
      </div>
    </button>
  );
}
