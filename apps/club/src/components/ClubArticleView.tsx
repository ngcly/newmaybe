import { lazy, Suspense } from 'react';
import { ArrowRight, BookOpen, RefreshCw } from 'lucide-react';
import type { Article, ArticleSummary, Comment, ReaderPreferences } from '../types';
import ArticleReaderSkeleton from './ArticleReaderSkeleton';

const ArticleReader = lazy(() => import('./ArticleReader'));

interface ClubArticleViewProps {
  activeArticleId: string | null;
  invalidPath: boolean;
  articleLoading: boolean;
  articleFailed: boolean;
  selectedArticle: Article | null;
  articles: ArticleSummary[];
  comments: Comment[] | null;
  preferences: ReaderPreferences;
  onPreferencesChange: (next: ReaderPreferences) => void;
  onResetPreferences: () => void;
  onBack: () => void;
  onSelectArticle: (article: ArticleSummary | null) => void;
  onRetry: () => void;
  onLikeArticle: (articleId: string) => Promise<void>;
  onAddComment: (
    articleId: string,
    author: string,
    content: string,
    parentId?: string,
  ) => Promise<void>;
  onLikeComment: (commentId: string) => Promise<void>;
}

export default function ClubArticleView({
  activeArticleId,
  invalidPath,
  articleLoading,
  articleFailed,
  selectedArticle,
  articles,
  comments,
  preferences,
  onPreferencesChange,
  onResetPreferences,
  onBack,
  onSelectArticle,
  onRetry,
  onLikeArticle,
  onAddComment,
  onLikeComment,
}: ClubArticleViewProps) {
  if (activeArticleId && selectedArticle?.id === activeArticleId) {
    return (
      <Suspense
        fallback={
          <ArticleReaderSkeleton
            summary={selectedArticle}
            theme={preferences.theme}
            onBack={onBack}
          />
        }
      >
        <ArticleReader
          key={selectedArticle.id}
          article={selectedArticle}
          allArticles={articles}
          comments={comments}
          commentsFailed={articleFailed && !comments}
          onRetryComments={onRetry}
          preferences={preferences}
          onPreferencesChange={onPreferencesChange}
          onResetPreferences={onResetPreferences}
          onBack={onBack}
          onSelectArticle={onSelectArticle}
          onLikeArticle={onLikeArticle}
          onAddComment={onAddComment}
          onLikeComment={onLikeComment}
        />
      </Suspense>
    );
  }

  if (activeArticleId && !invalidPath && articleLoading) {
    return (
      <ArticleReaderSkeleton
        summary={articles.find((article) => article.id === activeArticleId) ?? null}
        theme={preferences.theme}
        onBack={onBack}
      />
    );
  }

  return (
    <div className="club-empty club-page-state">
      <BookOpen aria-hidden="true" />
      <h1>{articleFailed ? '此篇暂时无法读取' : '此篇未能寻得'}</h1>
      <p role="status">
        {articleFailed ? '雅集暂时没有回音，请稍后再试。' : '篇章不存在，或已被作者收回。'}
      </p>
      <div className="club-empty-actions">
        {articleFailed && (
          <button className="club-outline-button" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            重新读取
          </button>
        )}
        <button className="club-text-link" onClick={onBack}>
          返回雅集广场 <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
