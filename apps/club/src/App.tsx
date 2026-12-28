import { useClubFeed } from './hooks/useClubFeed';
import { usePageMetadata } from './hooks/usePageMetadata';
import { useArticleRoute } from './hooks/useArticleRoute';
import { useReaderPreferences } from './hooks/useReaderPreferences';
import { useState, useEffect, useRef } from 'react';
import { resolveSubdomainBrowser as resolveSubdomain } from '@newmaybe/content/utils';
import { ArrowRight } from 'lucide-react';
import type { Article, ArticleSummary, Comment, FeedFilter } from './types';
import { TOPICS } from './data/topics';
import { ClubAPI, getCachedComments } from './lib/api';
import { initialArticle } from './lib/initial-article';
import Navbar from './components/Navbar';
import ArticleCard from './components/ArticleCard';
import ClubArticleView from './components/ClubArticleView';
import ClubFeedToolbar from './components/ClubFeedToolbar';
import ClubFeedEmpty from './components/ClubFeedEmpty';
import ClubSidebar from './components/ClubSidebar';
import ClubTopicsView from './components/ClubTopicsView';
import { ClubFooter, ClubHero } from './components/ClubPlazaChrome';
import { revealUnderNav } from './lib/reveal-under-nav';
import './club.css';

export default function App() {
  const [currentTab, setCurrentTab] = useState<'plaza' | 'topics'>('plaza');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const { articleId: activeArticleId, invalidPath, navigate, path } = useArticleRoute();
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(() =>
    initialArticle(activeArticleId),
  );
  // Bodies read in this session render at once on back/forward or a re-opened card (so the
  // browser can restore the scroll position) while the fresh copy loads; a 404 still removes them.
  const [readArticles, setReadArticles] = useState<Record<string, Article>>(() =>
    selectedArticle ? { [selectedArticle.id]: selectedArticle } : {},
  );
  const [articleLoading, setArticleLoading] = useState(Boolean(activeArticleId));
  // The route whose last request failed for a reason other than 404: keep its text, offer a retry.
  const [failedRoute, setFailedRoute] = useState<string | null>(null);
  // A route change is loading from its first render, so the 404 state never paints in between.
  const [loadingRoute, setLoadingRoute] = useState(activeArticleId);
  if (loadingRoute !== activeArticleId) {
    setLoadingRoute(activeArticleId);
    setArticleLoading(Boolean(activeArticleId));
    const read = activeArticleId ? readArticles[activeArticleId] : undefined;
    if (read && selectedArticle?.id !== activeArticleId) setSelectedArticle(read);
  }
  const articleFailed = Boolean(activeArticleId) && failedRoute === activeArticleId;
  usePageMetadata(
    selectedArticle?.id === activeArticleId ? selectedArticle : null,
    path,
    invalidPath
      ? 404
      : activeArticleId && !articleLoading && selectedArticle?.id !== activeArticleId
        ? articleFailed
          ? 503
          : 404
        : 200,
  );
  const selectArticle = (article: ArticleSummary | null) => {
    const full =
      article && 'content' in article && typeof article.content === 'string'
        ? (article as Article)
        : null;
    setSelectedArticle(full);
    navigate(article?.id || null);
  };
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const articleMutationVersions = useRef<Record<string, number>>({});
  const feedMutationVersion = useRef(0);
  const [syncVersion, setSyncVersion] = useState(0);

  const markMutation = (articleId: string) => {
    articleMutationVersions.current[articleId] =
      (articleMutationVersions.current[articleId] || 0) + 1;
    feedMutationVersion.current += 1;
  };

  const finishMutation = (articleId: string) => {
    markMutation(articleId);
    setSyncVersion((version) => version + 1);
  };

  // Reader Preferences
  const { preferences, setPreferences, resetPreferences } = useReaderPreferences();

  const query = new URLSearchParams({
    filter: feedFilter,
    q: searchQuery.trim(),
    ...(selectedTopicId ? { topicId: selectedTopicId } : {}),
  }).toString();
  const {
    articles,
    setArticles,
    stats: feedStats,
    loading: feedLoading,
    offline: feedOffline,
    nextOffset,
    loadMore,
  } = useClubFeed(query, syncVersion, feedMutationVersion);

  // Comments state
  const [commentsMap, setCommentsMap] = useState<Record<string, Comment[]>>(getCachedComments);
  const filterSummary = useRef<HTMLDivElement>(null);
  const feedToolbar = useRef<HTMLDivElement>(null);
  const topicChips = useRef<HTMLDivElement>(null);
  // Bumped when a filter is chosen away from the chip row (a card's topic, the topics page,
  // 全部连载): each request scrolls the list into view once, even if the filter was already set.
  const [revealRequest, setRevealRequest] = useState(0);
  const sidebarInner = useRef<HTMLDivElement>(null);
  const [sidebarFits, setSidebarFits] = useState(false);
  const trimmedQuery = searchQuery.trim();
  const searching = Boolean(trimmedQuery);

  // Searching hides the masthead; when a search starts, also bring the result summary up under
  // the sticky header, so results are never left below the fold (or behind the phone keyboard).
  useEffect(() => {
    if (searching && filterSummary.current) revealUnderNav(filterSummary.current);
  }, [searching]);

  // The chip row is the only sign of the active topic: keep the pressed chip inside the
  // (scrolling, on phones) row whenever the filter or the view changes.
  useEffect(() => {
    const chips = topicChips.current;
    const pressed = chips?.querySelector('[aria-pressed="true"]');
    if (!chips || !pressed) return;
    const row = chips.getBoundingClientRect();
    const chip = pressed.getBoundingClientRect();
    if (chip.left < row.left || chip.right > row.right)
      chips.scrollBy({ left: chip.left - row.left - (row.width - chip.width) / 2 });
  }, [selectedTopicId, feedFilter, currentTab, activeArticleId]);

  useEffect(() => {
    if (revealRequest && feedToolbar.current) revealUnderNav(feedToolbar.current);
  }, [revealRequest]);

  // The sidebar follows the reader only while all of it fits under the header (whose height
  // changes with the search row); otherwise it simply scrolls with the page.
  useEffect(() => {
    const inner = sidebarInner.current;
    const nav = document.querySelector('.club-nav');
    if (!inner || !nav) return;
    const measure = () =>
      setSidebarFits(
        inner.offsetHeight <= window.innerHeight - nav.getBoundingClientRect().height - 37,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    observer.observe(nav);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [currentTab, activeArticleId, invalidPath]);

  // Fetch comments from Cloudflare D1 when an article is opened
  useEffect(() => {
    if (activeArticleId) window.scrollTo(0, 0);
  }, [activeArticleId]);

  useEffect(() => {
    if (!activeArticleId) return;
    // A route change starts a fresh detail request, including direct links.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setArticleLoading(true);
    let active = true;
    const version = articleMutationVersions.current[activeArticleId] || 0;
    ClubAPI.fetchArticle(activeArticleId).then(({ article: refreshed, comments, notFound }) => {
      if (!active || (articleMutationVersions.current[activeArticleId] || 0) !== version) return;
      // A failed refresh keeps text already on screen; only a real 404 removes it.
      if (refreshed || notFound) setSelectedArticle(refreshed);
      setArticleLoading(false);
      setFailedRoute(refreshed || notFound ? null : activeArticleId);
      if (refreshed) {
        setReadArticles((prev) => ({ ...prev, [activeArticleId]: refreshed }));
        setCommentsMap((prev) => ({ ...prev, [activeArticleId]: comments }));
      } else if (notFound) {
        setReadArticles((prev) => {
          const next = { ...prev };
          delete next[activeArticleId];
          return next;
        });
      }
    });

    return () => {
      active = false;
    };
  }, [activeArticleId, syncVersion]);

  // Group all series for sidebar showcase
  const seriesMap = articles.reduce<
    Record<string, { title: string; count: number; author: string }>
  >((acc, cur) => {
    if (cur.seriesTitle) {
      if (!acc[cur.seriesTitle]) {
        acc[cur.seriesTitle] = { title: cur.seriesTitle, count: 0, author: cur.author };
      }
      acc[cur.seriesTitle].count += 1;
    }
    return acc;
  }, Object.create(null));
  const seriesList = feedStats?.series || Object.values(seriesMap);
  const topicCount = (id: string) =>
    feedStats?.topics[id] ?? articles.filter((a) => a.topicId === id).length;

  // Filtered articles
  const searchedArticles = articles.filter((a) => {
    if (!searching) return true;
    const q = trimmedQuery.toLowerCase();
    return (
      a.title.toLowerCase().includes(q) ||
      a.author.toLowerCase().includes(q) ||
      a.summary.toLowerCase().includes(q) ||
      (a.goldenQuote && a.goldenQuote.toLowerCase().includes(q)) ||
      (a.seriesTitle && a.seriesTitle.toLowerCase().includes(q))
    );
  });

  const topicFiltered = selectedTopicId
    ? searchedArticles.filter((a) => a.topicId === selectedTopicId)
    : searchedArticles;

  const displayedArticles = topicFiltered
    .filter((a) => {
      if (feedFilter === 'series') return Boolean(a.seriesTitle);
      return true;
    })
    .sort((a, b) => {
      if (feedFilter === 'featured') {
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return b.likes - a.likes;
      }
      if (feedFilter === 'latest') {
        return new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime();
      }
      if (feedFilter === 'series') {
        const sDiff = (a.seriesTitle || '').localeCompare(b.seriesTitle || '');
        if (sDiff !== 0) return sDiff;
        return (a.seriesOrder || 0) - (b.seriesOrder || 0);
      }
      return 0;
    });

  // Handlers
  const handleLikeArticle = async (articleId: string) => {
    markMutation(articleId);
    try {
      const likes = await ClubAPI.likeArticle(articleId);
      if (likes === null) return;
      setArticles((prev) => prev.map((a) => (a.id === articleId ? { ...a, likes } : a)));
      setSelectedArticle((prev) => (prev?.id === articleId ? { ...prev, likes } : prev));
    } finally {
      finishMutation(articleId);
    }
  };

  const handleAddComment = async (
    articleId: string,
    author: string,
    content: string,
    replyToId?: string,
    replyToAuthor?: string,
  ) => {
    markMutation(articleId);
    try {
      const saved = await ClubAPI.addComment(articleId, author, content, replyToId, replyToAuthor);
      setCommentsMap((prev) => ({
        ...prev,
        [articleId]: [
          saved,
          ...(prev[articleId] || []).filter((comment) => comment.id !== saved.id),
        ],
      }));

      setArticles((prev) =>
        prev.map((a) => (a.id === articleId ? { ...a, commentsCount: a.commentsCount + 1 } : a)),
      );
      setSelectedArticle((prev) =>
        prev?.id === articleId ? { ...prev, commentsCount: prev.commentsCount + 1 } : prev,
      );
    } finally {
      finishMutation(articleId);
    }
  };

  const handleLikeComment = async (commentId: string) => {
    const articleId = activeArticleId;
    if (articleId) markMutation(articleId);
    try {
      const likes = await ClubAPI.likeComment(commentId);
      setCommentsMap((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([key, comments]) => [
            key,
            comments.map((c) => (c.id === commentId ? { ...c, likes } : c)),
          ]),
        ),
      );
    } finally {
      if (articleId) finishMutation(articleId);
    }
  };

  const activeTopic = TOPICS.find((topic) => topic.id === selectedTopicId);
  const hasFilters = Boolean(searching || selectedTopicId || feedFilter === 'series');
  // Counts appear only once they describe the list on screen, never as a "0" while loading.
  const countsReady = !feedLoading && !feedOffline;
  // Topic and series totals are site-wide and arrive with every page, so they stay put while a
  // new filter loads; without server stats they only describe the unfiltered list. Under the
  // series tab or a search they would promise more than a chip delivers, so they step aside.
  const statsReady = feedStats !== undefined && !feedOffline;
  const siteCountsShown = statsReady || (countsReady && !hasFilters);
  const chipCount = (id: string) =>
    siteCountsShown && !searching && feedFilter !== 'series' ? topicCount(id) : null;
  const seriesCount = siteCountsShown ? seriesList.length : null;
  const selectTopicFromElsewhere = (topicId: string) => {
    setRevealRequest((request) => request + 1);
    setSelectedTopicId(topicId);
  };
  const shownTotal = !countsReady
    ? null
    : hasFilters
      ? nextOffset === null && displayedArticles.length > 0
        ? displayedArticles.length
        : null
      : (feedStats?.total ?? (nextOffset === null ? articles.length : null)) || null;
  const resetFilters = () => {
    setSearchQuery('');
    setSelectedTopicId(null);
    setFeedFilter('featured');
  };

  return (
    <div className="club-app">
      <a className="club-skip-link" href="#club-main">
        跳至正文
      </a>
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          selectArticle(null);
          setCurrentTab(tab);
        }}
        onOpenWriter={() => window.location.assign('/me')}
        resolveSubdomain={resolveSubdomain}
        searchQuery={searchQuery}
        onSearchChange={(value) => {
          setSearchQuery(value);
          if (value.trim()) {
            selectArticle(null);
            setCurrentTab('plaza');
          }
        }}
      />

      <main id="club-main" className="club-main" tabIndex={-1}>
        {activeArticleId || invalidPath ? (
          <ClubArticleView
            activeArticleId={activeArticleId}
            invalidPath={invalidPath}
            articleLoading={articleLoading}
            articleFailed={articleFailed}
            selectedArticle={selectedArticle}
            articles={articles}
            comments={selectedArticle ? (commentsMap[selectedArticle.id] ?? null) : null}
            preferences={preferences}
            onPreferencesChange={setPreferences}
            onResetPreferences={resetPreferences}
            onBack={() => selectArticle(null)}
            onSelectArticle={selectArticle}
            onRetry={() => setSyncVersion((version) => version + 1)}
            onLikeArticle={handleLikeArticle}
            onAddComment={handleAddComment}
            onLikeComment={handleLikeComment}
          />
        ) : currentTab === 'plaza' ? (
          <div className="club-container">
            {searching ? <h1 className="sr-only">文友雅集</h1> : <ClubHero />}

            <section className="club-feed-section" aria-labelledby="club-feed-title">
              <h2 id="club-feed-title" className="sr-only">
                翻开新的一页
              </h2>
              <ClubFeedToolbar
                feedToolbar={feedToolbar}
                topicChips={topicChips}
                filterSummary={filterSummary}
                feedFilter={feedFilter}
                seriesCount={seriesCount}
                shownTotal={shownTotal}
                selectedTopicId={selectedTopicId}
                activeTopic={activeTopic}
                searching={searching}
                countsReady={countsReady}
                nextOffset={nextOffset}
                displayedCount={displayedArticles.length}
                feedLoading={feedLoading}
                feedOffline={feedOffline}
                trimmedQuery={trimmedQuery}
                chipCount={chipCount}
                onSelectFilter={(value) => {
                  setFeedFilter(value);
                  setSelectedTopicId(null);
                }}
                onSelectTopic={setSelectedTopicId}
                onClearSearch={() => setSearchQuery('')}
              />
              <div className="club-reading-layout">
                <div className="club-feed" aria-busy={feedLoading}>
                  {displayedArticles.length === 0 ? (
                    <ClubFeedEmpty
                      feedLoading={feedLoading}
                      feedOffline={feedOffline}
                      activeTopic={activeTopic}
                      searching={searching}
                      feedFilter={feedFilter}
                      hasFilters={hasFilters}
                      onRetry={() => setSyncVersion((version) => version + 1)}
                      onResetFilters={resetFilters}
                    />
                  ) : (
                    <>
                      {feedOffline && (
                        <p className="club-feed-notice" role="status">
                          更新暂未完成，当前保留已加载的篇章。
                          <button
                            className="club-text-link"
                            onClick={() => setSyncVersion((version) => version + 1)}
                          >
                            重试
                          </button>
                        </p>
                      )}
                      {displayedArticles.map((article) => (
                        <ArticleCard
                          key={article.id}
                          article={{
                            ...article,
                            commentsCount: commentsMap[article.id]?.length ?? article.commentsCount,
                          }}
                          showFeaturedFlag={feedFilter !== 'featured'}
                          onSelect={selectArticle}
                          onSelectTopic={selectTopicFromElsewhere}
                        />
                      ))}
                    </>
                  )}
                  {nextOffset !== null && displayedArticles.length > 0 && (
                    <button disabled={feedLoading} onClick={loadMore} className="club-load-more">
                      {feedLoading ? '正在加载…' : '加载更多篇章'}
                      <ArrowRight aria-hidden="true" />
                    </button>
                  )}
                  {!feedLoading &&
                    !feedOffline &&
                    displayedArticles.length > 0 &&
                    nextOffset === null && (
                      <p className="club-feed-end">
                        读到这里，歇一歇也好。<span aria-hidden="true">◇</span>
                      </p>
                    )}
                </div>

                <ClubSidebar
                  sidebarFits={sidebarFits}
                  sidebarInner={sidebarInner}
                  seriesList={seriesList}
                  selectedTopicId={selectedTopicId}
                  chipCount={chipCount}
                  onSelectSeries={(title) => {
                    setSearchQuery(title);
                    setFeedFilter('series');
                    setSelectedTopicId(null);
                  }}
                  onShowAllSeries={() => {
                    setRevealRequest((request) => request + 1);
                    setSearchQuery('');
                    setSelectedTopicId(null);
                    setFeedFilter('series');
                  }}
                  onShowAllTopics={() => setCurrentTab('topics')}
                  onSelectTopic={selectTopicFromElsewhere}
                />
              </div>
            </section>
          </div>
        ) : (
          <ClubTopicsView
            selectedTopicId={selectedTopicId}
            topicCount={topicCount}
            onSelectTopic={(topicId) => {
              selectTopicFromElsewhere(topicId);
              setCurrentTab('plaza');
            }}
          />
        )}
      </main>
      <ClubFooter resolveSubdomain={resolveSubdomain} />
    </div>
  );
}
