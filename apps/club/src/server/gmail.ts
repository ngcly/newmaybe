import type { Env } from '../worker';
import { InputError } from './input';

function base64(text: string) {
  return btoa(
    Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(''),
  );
}

const KNOWN_OAUTH_ERRORS = new Set([
  'invalid_client',
  'invalid_grant',
  'invalid_request',
  'unauthorized_client',
  'unsupported_grant_type',
  'invalid_scope',
  'access_denied',
]);

const KNOWN_GMAIL_REASONS = new Set([
  'accessNotConfigured',
  'insufficientPermissions',
  'authError',
  'dailyLimitExceeded',
  'rateLimitExceeded',
  'userRateLimitExceeded',
  'failedPrecondition',
  'invalidArgument',
  'PERMISSION_DENIED',
  'UNAUTHENTICATED',
  'INVALID_ARGUMENT',
]);

function safeKnownCode(value: unknown, allowed: Set<string>): string {
  return typeof value === 'string' && allowed.has(value) ? value : '';
}

function mailCredentials(env: Env) {
  return {
    clientId: env.GMAIL_CLIENT_ID?.trim() || '',
    clientSecret: env.GMAIL_CLIENT_SECRET?.trim() || '',
    refreshToken: env.GMAIL_REFRESH_TOKEN?.trim() || '',
    sender: env.GMAIL_SENDER?.trim() || '',
  };
}

export function requireMailConfiguration(env: Env) {
  const { clientId, clientSecret, refreshToken, sender } = mailCredentials(env);
  if (
    !clientId ||
    !clientSecret ||
    !refreshToken ||
    !sender ||
    !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(sender)
  )
    throw new InputError('登录邮件服务尚未配置，请联系站主', 503);
}

interface CachedAccessToken {
  key: string;
  token: string;
  expiresAt: number;
}

let cachedAccessToken: CachedAccessToken | null = null;

async function getAccessToken(env: Env, forceRefresh = false): Promise<string> {
  const { clientId, clientSecret, refreshToken } = mailCredentials(env);
  const cacheKey = `${clientId}:${refreshToken}`;
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedAccessToken &&
    cachedAccessToken.key === cacheKey &&
    cachedAccessToken.expiresAt > now
  ) {
    return cachedAccessToken.token;
  }
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
    signal: AbortSignal.timeout(10000),
  });
  const token = (await tokenResponse.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  } | null;
  if (!tokenResponse.ok || !token?.access_token) {
    const code = safeKnownCode(token?.error, KNOWN_OAUTH_ERRORS);
    throw Error(`token:${tokenResponse.status}${code ? `:${code}` : ''}`);
  }
  if (typeof token.expires_in === 'number' && token.expires_in > 120) {
    cachedAccessToken = {
      key: cacheKey,
      token: token.access_token,
      expiresAt: now + (token.expires_in - 60) * 1000,
    };
  } else {
    cachedAccessToken = null;
  }
  return token.access_token;
}

export async function sendLoginCode(env: Env, email: string, code: string) {
  requireMailConfiguration(env);
  const { sender } = mailCredentials(env);
  try {
    const text = `你的文友雅集登录验证码是：${code}\n\n10 分钟内有效，请勿向他人提供。若非本人操作，请忽略此邮件。`;
    const mime = [
      `From: ${sender}`,
      `To: ${email}`,
      `Subject: =?UTF-8?B?${base64('文友雅集 · 登录验证码')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      base64(text),
    ].join('\r\n');
    const raw = base64(mime).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const postMessage = (accessToken: string) =>
      fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(10000),
      });

    let accessToken = await getAccessToken(env);
    let response = await postMessage(accessToken);
    if (response.status === 401 && cachedAccessToken) {
      cachedAccessToken = null;
      accessToken = await getAccessToken(env, true);
      response = await postMessage(accessToken);
    }
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { status?: string; errors?: Array<{ reason?: string }> };
      } | null;
      const reason =
        safeKnownCode(payload?.error?.errors?.[0]?.reason, KNOWN_GMAIL_REASONS) ||
        safeKnownCode(payload?.error?.status, KNOWN_GMAIL_REASONS);
      throw Error(`send:${response.status}${reason ? `:${reason}` : ''}`);
    }
  } catch (error) {
    // Log only safe stage/status/code, never provider bodies, tokens, email contents or codes.
    const stage =
      error instanceof Error && /^(token|send):\d+(?::[a-z0-9_.-]+)?$/i.test(error.message)
        ? error.message
        : 'network';
    console.error(`Gmail login code delivery failed (${stage})`);
    throw new InputError('验证码暂时无法发送，请稍后重试', 503);
  }
}
