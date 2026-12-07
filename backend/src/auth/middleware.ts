import type { Context } from 'hono';
import {
  deleteCookie,
  getCookie,
  setCookie as setHonoCookie,
} from 'hono/cookie';
import { createMiddleware } from 'hono/factory';

import type { Config } from '../config';
import { refreshTokens } from './google';
import type { Account, Session, SessionStore } from './sessions';
import { sessionExpiresAt } from './sessions';

/** Access token of DEV_LOGIN accounts (no Google involved). */
export const LOCAL_TOKEN = 'local-dev-token';

export function sessionCookieName(config: Config) {
  // __Host- pins the cookie to this exact host over HTTPS.
  return config.secureCookies ? '__Host-sid' : 'sid';
}

/** Set by tools.required; read with c.get('session') and c.get('account'). */
export type SessionEnv = {
  Variables: { session: Session; account: Account };
};
/** Set by tools.optional. */
export type OptionalSessionEnv = {
  Variables: { session: Session | undefined; account: Account | undefined };
};

const REFRESH_MARGIN = 5 * 60 * 1000;

export type SessionTools = ReturnType<typeof createSessionTools>;

export function createSessionTools(config: Config, sessions: SessionStore) {
  const cookieName = sessionCookieName(config);
  // Several displays share an account: they share one refresh too.
  const refreshing = new Map<string, Promise<Account | undefined>>();

  async function refresh(account: Account) {
    if (!account.refreshToken) return undefined;
    const pending = refreshing.get(account.id);
    if (pending) return pending;
    const task = (async () => {
      try {
        const tokens = await refreshTokens(config, account.refreshToken ?? '');
        return sessions.updateAccount(account.id, {
          accessToken: tokens.accessToken,
          accessExpiresAt: tokens.accessExpiresAt,
          refreshToken: tokens.refreshToken ?? account.refreshToken,
        });
      } catch (error) {
        console.warn(`Token refresh failed for ${account.email}:`, error);
        sessions.deleteAccount(account.id);
        return undefined;
      } finally {
        refreshing.delete(account.id);
      }
    })();
    refreshing.set(account.id, task);
    return task;
  }

  /** The account with a usable access token (refreshed if needed), or undefined. */
  async function fresh(account: Account) {
    if (
      account.accessExpiresAt &&
      account.accessExpiresAt - REFRESH_MARGIN < Date.now()
    ) {
      return refresh(account);
    }
    return account;
  }

  function setCookie(c: Context, session: Session) {
    setHonoCookie(c, cookieName, session.id, {
      httpOnly: true,
      secure: config.secureCookies,
      sameSite: 'Lax',
      path: '/',
      maxAge: Math.floor((sessionExpiresAt(session) - Date.now()) / 1000),
    });
  }

  function clearCookie(c: Context) {
    deleteCookie(c, cookieName, {
      httpOnly: true,
      secure: config.secureCookies,
      sameSite: 'Lax',
      path: '/',
    });
  }

  /** The caller's session and account (with a usable token), or undefined. */
  async function load(c: Context) {
    const found = sessions.get(getCookie(c, cookieName));
    if (!found) return undefined;
    const account = await fresh(found.account);
    if (!account) return undefined;
    // Sliding expiry: re-send the cookie whenever the session's expiry moves.
    if (sessions.touch(found.session)) setCookie(c, found.session);
    return { session: found.session, account };
  }

  const signInFirst = (c: Context) => {
    clearCookie(c);
    return c.json({ error: 'Sign in first' }, 401);
  };

  /** c.get('session') is the caller's session, or undefined. */
  const optional = createMiddleware<OptionalSessionEnv>(async (c, next) => {
    const loaded = await load(c);
    c.set('session', loaded?.session);
    c.set('account', loaded?.account);
    await next();
  });

  /** Signed in; c.get('session') and c.get('account') are theirs. */
  const required = createMiddleware<SessionEnv>(async (c, next) => {
    const loaded = await load(c);
    if (!loaded) return signInFirst(c);
    c.set('session', loaded.session);
    c.set('account', loaded.account);
    await next();
  });

  return { load, setCookie, clearCookie, optional, required };
}
