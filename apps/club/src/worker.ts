// Note: see .agents/notes/implemented/2026-12-28-club-worker-first-and-public-isolation.md
import { articlePage } from './server/article-page';
import { featuredPage } from './server/featured-page';
import { mapArticle, mapComment, type RawArticleRow, type RawCommentRow } from './server/rows';
import { publishedIssues } from './lib/featured';
import { readFeed } from './server/feed';
import { readInput, commentInput, InputError, sourceKey } from './server/input';
import { authRoute } from './server/auth';
import { manuscriptRoute } from './server/manuscripts';
import { protectWrite, json, rateLimit, applySecurityHeaders } from './server/http';
import type { Comment } from './types';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: Record<string, unknown>;
  error?: string;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

export interface Env {
  DB: D1Database;
  AUTH_SECRET?: string;
  CLUB_ADMIN_EMAILS?: string;
  GMAIL_SENDER?: string;
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

type WriteAction = 'comment' | 'like';
const WRITE_LIMITS: Record<WriteAction, number> = {
  comment: 20,
  like: 60,
};

function decodeParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new InputError('无效的标识参数', 400);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/featured' || url.pathname.startsWith('/featured/')) {
      return featuredPage(request, env.ASSETS, undefined, env.DB);
    }

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { Allow: 'GET, HEAD, POST, PUT, DELETE' },
      });
    }

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      (url.pathname === '/articles' || url.pathname.startsWith('/articles/'))
    ) {
      return articlePage(request, env);
    }

    if (url.pathname === '/me/' || url.pathname === '/admin/') {
      url.pathname = url.pathname.slice(0, -1);
      return Response.redirect(url.toString(), 308);
    }

    if (['/me', '/admin'].includes(url.pathname)) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
      const shell = await env.ASSETS?.fetch(new Request(new URL('/', url)));
      if (!shell?.ok) {
        await shell?.body?.cancel();
        return new Response('暂时无法打开写作空间', { status: 503 });
      }
      const headers = new Headers(shell.headers);
      headers.set('X-Robots-Tag', 'noindex');
      headers.set('Cache-Control', 'no-store');
      applySecurityHeaders(headers);
      if (request.method === 'HEAD') await shell.body?.cancel();
      return new Response(request.method === 'HEAD' ? null : shell.body, { headers });
    }
    // Other documents and static files use the asset binding.
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not Found', { status: 404 });
    }

    try {
      protectWrite(request);
      if (url.pathname.startsWith('/api/auth/')) return await authRoute(request, env);
      if (
        url.pathname === '/api/manuscripts' ||
        url.pathname.startsWith('/api/manuscripts/') ||
        url.pathname.startsWith('/api/admin/')
      )
        return await manuscriptRoute(request, env);
      // Public summaries only. Never pass cookies, draft metadata or comments to other domains.
      if (request.method === 'GET' && url.pathname === '/api/reading') {
        const issues = publishedIssues()
          .filter((item) => item.sourcePost)
          .map(({ slug, title, sourcePost, description }) => ({
            slug,
            title,
            sourcePost,
            description,
          }));
        const { articles } = await readFeed(new URL('/api/articles?limit=6', url), env.DB);
        return json(
          {
            issues,
            articles: articles.map(({ id, title, author, summary }) => ({
              id,
              title,
              author,
              summary,
            })),
          },
          200,
          { 'Access-Control-Allow-Origin': '*' },
        );
      }
      // 1. GET /api/articles - List articles with optional filter, topic, search
      if (request.method === 'GET' && url.pathname === '/api/articles') {
        return json(await readFeed(url, env.DB), 200);
      }

      // 2. GET /api/articles/:id - Get single article & its comments
      const articleDetailMatch = url.pathname.match(/^\/api\/articles\/([^/]+)$/);
      if (request.method === 'GET' && articleDetailMatch) {
        const id = decodeParam(articleDetailMatch[1]);
        const row = await env.DB.prepare('SELECT * FROM published_articles WHERE id = ?')
          .bind(id)
          .first<RawArticleRow>();

        if (!row) {
          return json({ error: '篇章未找到' }, 404);
        }

        const { results: commentRows } = await env.DB.prepare(
          'SELECT * FROM comments WHERE article_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 200',
        )
          .bind(id)
          .all<RawCommentRow>();

        return json(
          {
            article: mapArticle(row),
            comments: commentRows.map(mapComment),
          },
          200,
        );
      }

      // 4. POST /api/articles/:id/like - Like article
      const articleLikeMatch = url.pathname.match(/^\/api\/articles\/([^/]+)\/like$/);
      if (request.method === 'POST' && articleLikeMatch) {
        const id = decodeParam(articleLikeMatch[1]);
        const source = await sourceKey(request, env.AUTH_SECRET);
        await rateLimit(env.DB, `like:${source}`, WRITE_LIMITS.like);
        const exists = await env.DB.prepare('SELECT id FROM published_articles WHERE id = ?')
          .bind(id)
          .first();
        if (!exists) throw new InputError('篇章未找到', 404);
        await env.DB.prepare(
          'INSERT OR IGNORE INTO article_likes (article_id, source) VALUES (?, ?)',
        )
          .bind(id, source)
          .run();
        const row = await env.DB.prepare('SELECT likes FROM articles WHERE id = ?')
          .bind(id)
          .first<{ likes: number }>();
        return json({ success: true, likes: row?.likes ?? 0 }, 200);
      }

      // 5. POST /api/articles/:id/comments - Add comment
      const addCommentMatch = url.pathname.match(/^\/api\/articles\/([^/]+)\/comments$/);
      if (request.method === 'POST' && addCommentMatch) {
        const articleId = decodeParam(addCommentMatch[1]);
        const body = commentInput(await readInput(request));
        const content = body.content;
        const article = await env.DB.prepare('SELECT id FROM published_articles WHERE id = ?')
          .bind(articleId)
          .first();
        if (!article) throw new InputError('篇章未找到', 404);
        let parent: RawCommentRow | null = null;
        if (body.replyToId) {
          parent = await env.DB.prepare('SELECT * FROM comments WHERE id = ? AND article_id = ?')
            .bind(body.replyToId, articleId)
            .first<RawCommentRow>();
          if (!parent) throw new InputError('回复对象不存在或不属于当前篇章');
        }
        const source = await sourceKey(request, env.AUTH_SECRET);
        await rateLimit(env.DB, `comment:${source}`, WRITE_LIMITS.comment);

        const newComment: Comment = {
          id: `comm-${crypto.randomUUID()}`,
          articleId,
          author: body.author?.trim().slice(0, 30) || '文友',
          content,
          createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          likes: 0,
          replyToId: parent ? parent.reply_to_id || parent.id : undefined,
          replyToAuthor: parent?.author,
        };

        const batchResults = await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO comments (id, article_id, author, content, likes, created_at, reply_to_id, reply_to_author)
             SELECT ?, ?, ?, ?, ?, ?, ?, ?
             WHERE EXISTS (SELECT 1 FROM published_articles WHERE id = ?)`,
          ).bind(
            newComment.id,
            newComment.articleId,
            newComment.author,
            newComment.content,
            newComment.likes,
            newComment.createdAt,
            newComment.replyToId || null,
            newComment.replyToAuthor || null,
            articleId,
          ),
          env.DB.prepare(
            'UPDATE articles SET comments_count = comments_count + 1 WHERE id = ? AND EXISTS (SELECT 1 FROM comments WHERE id = ?)',
          ).bind(articleId, newComment.id),
        ]);
        if (batchResults[0]?.meta?.changes !== 1) throw new InputError('篇章未找到', 404);

        return json({ success: true, comment: newComment }, 201);
      }

      // 6. POST /api/comments/:id/like - Like comment
      const commentLikeMatch = url.pathname.match(/^\/api\/comments\/([^/]+)\/like$/);
      if (request.method === 'POST' && commentLikeMatch) {
        const commentId = decodeParam(commentLikeMatch[1]);
        const source = await sourceKey(request, env.AUTH_SECRET);
        await rateLimit(env.DB, `like:${source}`, WRITE_LIMITS.like);
        const exists = await env.DB.prepare(
          'SELECT id FROM comments WHERE id = ? AND article_id IN (SELECT id FROM published_articles)',
        )
          .bind(commentId)
          .first();
        if (!exists) throw new InputError('评注未找到', 404);
        await env.DB.prepare(
          'INSERT OR IGNORE INTO comment_likes (comment_id, source) VALUES (?, ?)',
        )
          .bind(commentId, source)
          .run();
        const row = await env.DB.prepare('SELECT likes FROM comments WHERE id = ?')
          .bind(commentId)
          .first<{ likes: number }>();
        return json({ success: true, likes: row?.likes ?? 0 }, 200);
      }

      return json({ error: 'Endpoint Not Found' }, 404);
    } catch (err) {
      if (err instanceof InputError) return json({ error: err.message }, err.status);
      console.error('API Error:', err);
      return json(
        {
          error: '服务内部异常，请稍后重试',
        },
        500,
      );
    }
  },
};
