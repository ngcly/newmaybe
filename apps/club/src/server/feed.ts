import type { D1Database } from '../worker';
import type { ArticlePage } from '../types';
import { mapArticleSummary, type RawArticleSummaryRow } from './rows';

export async function readFeed(url: URL, db: D1Database): Promise<ArticlePage> {
  const integer = (key: string, fallback: number, max: number) => {
    const value = Number(url.searchParams.get(key) ?? fallback);
    return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, max) : fallback;
  };
  const limit = Math.max(1, integer('limit', 20, 50));
  const offset = integer('offset', 0, 1_000_000);
  const bindings: unknown[] = [];
  const conditions: string[] = [];
  for (const [param, column] of [
    ['topicId', 'topic_id'],
    ['seriesTitle', 'series_title'],
    ['author', 'author'],
  ]) {
    const value = url.searchParams.get(param);
    if (value) {
      conditions.push(`${column} = ?`);
      bindings.push(value);
    }
  }
  const filter = url.searchParams.get('filter');
  if (filter === 'series') conditions.push("series_title IS NOT NULL AND series_title != ''");
  const query = url.searchParams.get('q')?.trim().toLowerCase().slice(0, 200);
  if (query) {
    conditions.push(
      '(INSTR(LOWER(title), ?) > 0 OR INSTR(LOWER(author), ?) > 0 OR INSTR(LOWER(summary), ?) > 0 OR INSTR(LOWER(golden_quote), ?) > 0 OR INSTR(LOWER(series_title), ?) > 0)',
    );
    bindings.push(...Array(5).fill(query));
  }
  const order =
    filter === 'featured'
      ? 'featured DESC, likes DESC, pub_date DESC, id DESC'
      : filter === 'series'
        ? 'series_title ASC, author ASC, series_order ASC, id ASC'
        : 'pub_date DESC, created_at DESC, id DESC';
  // Article bodies are fetched only by the detail endpoint.
  const columns =
    'id, title, summary, author, author_seal, topic_id, topic_name, pub_date, reading_time, word_count, likes, comments_count, series_title, series_order, golden_quote, featured, created_at';
  const feedQuery = db
    .prepare(
      `SELECT ${columns} FROM published_articles${conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''} ORDER BY ${order} LIMIT ? OFFSET ?`,
    )
    .bind(...bindings, limit + 1, offset);

  if (offset > 0) {
    const { results } = await feedQuery.all<RawArticleSummaryRow>();
    return {
      articles: results.slice(0, limit).map(mapArticleSummary),
      nextOffset: results.length > limit ? offset + limit : null,
    };
  }

  const topicsQuery = db.prepare(
    'SELECT topic_id, count(*) AS count FROM published_articles GROUP BY topic_id',
  );
  // Group series per author (via manuscripts.author_id) so identically titled series from
  // different authors do not collide.
  const seriesQuery = db.prepare(
    `SELECT a.series_title AS title, count(*) AS count, MAX(a.author) AS author
     FROM articles a
     JOIN manuscripts m ON m.id = a.id
     WHERE m.is_public = 1 AND a.series_title IS NOT NULL AND a.series_title != ''
     GROUP BY m.author_id, a.series_title
     ORDER BY a.series_title, author`,
  );

  const [feedResult, topicsResult, seriesResult] = await Promise.all([
    feedQuery.all<RawArticleSummaryRow>(),
    topicsQuery.all<{ topic_id: string; count: number }>(),
    seriesQuery.all<{ title: string; count: number; author: string }>(),
  ]);
  const results = feedResult.results;
  const topics = topicsResult.results;
  const series = seriesResult.results;
  return {
    articles: results.slice(0, limit).map(mapArticleSummary),
    nextOffset: results.length > limit ? offset + limit : null,
    stats: {
      total: topics.reduce((sum, topic) => sum + topic.count, 0),
      topics: Object.fromEntries(topics.map((t) => [t.topic_id, t.count])),
      series,
    },
  };
}
