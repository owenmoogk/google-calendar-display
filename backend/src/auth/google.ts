import { z } from 'zod';

import type { Config } from '../config';
import { GoogleError, HttpError } from '../http';

/** Read-only: the calendar list and events, nothing else in the account. */
const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
];

export async function googleApi(token: string, url: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // keep statusText
    }
    throw new GoogleError(res.status, message);
  }
  return res;
}

const tokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number().optional(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
});

const tokenErrorSchema = z.object({
  error: z.string(),
  error_description: z.string().optional(),
});

async function requestToken(config: Config, params: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      ...params,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body: unknown = await res.json();
  const parsed = tokenResponseSchema.safeParse(body);
  if (!res.ok || !parsed.success) {
    const error = tokenErrorSchema.safeParse(body);
    throw new HttpError(
      401,
      error.success
        ? `Google sign-in failed: ${error.data.error_description ?? error.data.error}`
        : 'Google sign-in failed'
    );
  }
  const t = parsed.data;
  return {
    accessToken: t.access_token,
    accessExpiresAt: t.expires_in
      ? Date.now() + t.expires_in * 1000
      : undefined,
    refreshToken: t.refresh_token,
    scope: t.scope ?? '',
  };
}

export function authorizeUrl(config: Config, state: string) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', config.google.clientId);
  url.searchParams.set('redirect_uri', `${config.publicUrl}/auth/callback`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPES.join(' '));
  url.searchParams.set('state', state);
  // A refresh token, so the display keeps working after the first hour.
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  return url.toString();
}

export async function exchangeCode(config: Config, code: string) {
  const tokens = await requestToken(config, {
    code,
    grant_type: 'authorization_code',
    redirect_uri: `${config.publicUrl}/auth/callback`,
  });
  // Google lets people untick scopes on the consent screen.
  const granted = new Set(tokens.scope.split(' '));
  if (!SCOPES.slice(3).every((scope) => granted.has(scope))) {
    throw new HttpError(
      403,
      'Calendar access was not granted. Sign in again and allow both calendar permissions.'
    );
  }
  return tokens;
}

export async function refreshTokens(config: Config, refreshToken: string) {
  return requestToken(config, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
}

/** Best effort: invalidates the grant on Google's side at logout. */
export async function revokeToken(token: string) {
  try {
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.warn('Token revoke failed:', error);
  }
}

const userSchema = z.object({
  sub: z.string(),
  email: z.string(),
  name: z.string().optional(),
  picture: z.string().optional(),
});

export async function fetchUser(token: string) {
  const res = await googleApi(
    token,
    'https://openidconnect.googleapis.com/v1/userinfo'
  );
  return userSchema.parse(await res.json());
}
