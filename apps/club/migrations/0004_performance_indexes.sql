-- Performance indexes for published_articles view, author session lookups, and feed/review sorting.
CREATE INDEX IF NOT EXISTS idx_manuscripts_public ON manuscripts (is_public, id);
CREATE INDEX IF NOT EXISTS idx_author_sessions_author ON author_sessions (author_id);
CREATE INDEX IF NOT EXISTS idx_manuscripts_review_updated ON manuscripts (status, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_articles_featured_sort ON articles (featured DESC, likes DESC, pub_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_articles_latest_sort ON articles (pub_date DESC, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_articles_series_sort ON articles (series_title, series_order, id);
