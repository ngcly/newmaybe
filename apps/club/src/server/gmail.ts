import type { Env } from '../worker';
import { InputError } from './input';

function base64(text: string) {
  return btoa(
    Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(''),
  );
}

export function requireMailConfiguration(env: Env) {
  if (
    !env.GMAIL_CLIENT_ID ||
    !env.GMAIL_CLIENT_SECRET ||
    !env.GMAIL_REFRESH_TOKEN ||
    !env.GMAIL_SENDER ||
    !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(env.GMAIL_SENDER)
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
  const cacheKey = `${env.GMAIL_CLIENT_ID}:${env.GMAIL_REFRESH_TOKEN}`;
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
    body: new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID!,
      client_secret: env.GMAIL_CLIENT_SECRET!,
      refresh_token: env.GMAIL_REFRESH_TOKEN!,
      grant_type: 'refresh_token',
    }),
    signal: AbortSignal.timeout(10000),
  });
  const token = (await tokenResponse.json()) as { access_token?: string; expires_in?: number };
  if (!tokenResponse.ok || !token.access_token) throw Error(`token:${tokenResponse.status}`);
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
  try {
    const text = `你的文友雅集登录验证码是：${code}\n\n10 分钟内有效，请勿向他人提供。若非本人操作，请忽略此邮件。`;
    const mime = [
      `From: ${env.GMAIL_SENDER}`,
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
    if (!response.ok) throw Error(`send:${response.status}`);
  } catch (error) {
    // Log only safe stage/status, never provider bodies, tokens, email contents or codes.
    const stage =
      error instanceof Error && /^(token|send):\d+$/.test(error.message)
        ? error.message
        : 'network';
    console.error(`Gmail login code delivery failed (${stage})`);
    throw new InputError('验证码暂时无法发送，请稍后重试', 503);
  }
}
