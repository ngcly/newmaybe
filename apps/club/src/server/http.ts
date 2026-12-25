import { InputError } from './input';
import type { D1Database } from '../worker';

export function securityHeaders(options?: {
  csp?: string;
  frameDeny?: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (options?.frameDeny !== false) headers['X-Frame-Options'] = 'DENY';
  if (options?.csp) headers['Content-Security-Policy'] = options.csp;
  else if (options?.frameDeny !== false)
    headers['Content-Security-Policy'] = "frame-ancestors 'none'";
  return headers;
}

export function applySecurityHeaders(
  headers: Headers,
  options?: { csp?: string; frameDeny?: boolean },
): Headers {
  for (const [key, value] of Object.entries(securityHeaders(options))) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return headers;
}

export function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...securityHeaders(),
      ...headers,
    },
  });
}

export function protectWrite(request: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const origin = request.headers.get('Origin');
  if (
    request.headers.get('X-Club-Request') !== '1' ||
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get('Sec-Fetch-Site') === 'cross-site'
  )
    throw new InputError('请从文友雅集页面操作', 403);
}

// Probabilistically prune expired write_limits windows instead of executing an extra DELETE on every write.
export async function rateLimit(db: D1Database, key: string, maximum: number, seconds = 3600) {
  const start = Math.floor(Date.now() / 1000 / seconds) * seconds;
  const result = await db
    .prepare(
      `INSERT INTO write_limits (key, period_start, hits) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET hits = hits + 1 WHERE hits < ? RETURNING hits`,
    )
    .bind(`${key}:${start}`, start, maximum)
    .first();
  if (!result) throw new InputError('操作过于频繁，请稍后再试', 429);
  if (Math.random() < 0.02) {
    await db
      .prepare('DELETE FROM write_limits WHERE period_start < ?')
      .bind(start - 86400)
      .run();
  }
}
