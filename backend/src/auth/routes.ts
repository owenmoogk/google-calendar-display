import type { Me, PairStart, PairStatus } from '@gcal/shared';
import {
  PAIR_ALPHABET,
  PAIR_CODE_LENGTH,
  pairApproveSchema,
} from '@gcal/shared';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomBytes, randomInt } from 'node:crypto';

import type { Config } from '../config';
import { HttpError, json } from '../http';
import { authorizeUrl, exchangeCode, fetchUser, revokeToken } from './google';
import type { SessionTools } from './middleware';
import { LOCAL_TOKEN } from './middleware';
import type { Account, SessionStore } from './sessions';

const STATE_COOKIE = 'oauth_state';
const STATE_TTL = 10 * 60 * 1000;
const PAIR_TTL = 10 * 60 * 1000;
/** /auth/login and /auth/pair are public; this bounds the memory they can use. */
const MAX_PENDING = 1000;

type Pairing = { code: string; expires: number; accountId?: string };

/** Drops expired entries, then the oldest if the map is full. */
function makeRoom<T extends { expires: number }>(map: Map<string, T>) {
  const now = Date.now();
  for (const [key, value] of map) {
    if (value.expires < now) map.delete(key);
  }
  // Maps keep insertion order, so this drops the oldest.
  if (map.size >= MAX_PENDING) map.delete(map.keys().next().value ?? '');
}

function newPairCode() {
  return Array.from(
    { length: PAIR_CODE_LENGTH },
    () => PAIR_ALPHABET[randomInt(PAIR_ALPHABET.length)]
  ).join('');
}

const toMe = (account: Account): Me => ({
  id: account.id,
  email: account.email,
  name: account.name,
  picture: account.picture,
});

export function authRoutes(
  config: Config,
  sessions: SessionStore,
  tools: SessionTools
) {
  const pendingLogins = new Map<
    string,
    { returnTo: string; expires: number }
  >();
  /** pairId (known only to the display) → its code and, once approved, account. */
  const pairings = new Map<string, Pairing>();

  const safeReturnTo = (value: unknown) =>
    typeof value === 'string' && value.startsWith(config.frontendUrl)
      ? value
      : config.frontendUrl;

  return (
    new Hono()
      .get('/login', (c) => {
        const returnTo = safeReturnTo(c.req.query('returnTo'));
        if (config.devLogin) {
          // ?as=<name> signs in as that fake user.
          const name = (c.req.query('as') ?? 'local-dev').replace(
            /[^\w-]/g,
            ''
          );
          const account = sessions.saveAccount({
            id: `dev-${name || 'local-dev'}`,
            email: `${name || 'local-dev'}@example.com`,
            name: name || 'local-dev',
            accessToken: LOCAL_TOKEN,
          });
          tools.setCookie(c, sessions.create(account.id));
          return c.redirect(returnTo);
        }

        makeRoom(pendingLogins);
        const state = randomBytes(16).toString('hex');
        pendingLogins.set(state, { returnTo, expires: Date.now() + STATE_TTL });
        setCookie(c, STATE_COOKIE, state, {
          httpOnly: true,
          secure: config.secureCookies,
          sameSite: 'Lax',
          path: '/auth',
          maxAge: STATE_TTL / 1000,
        });
        return c.redirect(authorizeUrl(config, state));
      })

      .get('/callback', async (c) => {
        const code = c.req.query('code');
        const state = c.req.query('state');
        const cookieState = getCookie(c, STATE_COOKIE);
        deleteCookie(c, STATE_COOKIE, { path: '/auth' });

        const entry =
          typeof state === 'string' ? pendingLogins.get(state) : undefined;
        if (typeof state === 'string') pendingLogins.delete(state);
        if (!entry || state !== cookieState || entry.expires < Date.now()) {
          throw new HttpError(
            400,
            'Sign-in expired or was tampered with, try again'
          );
        }
        if (typeof code !== 'string') {
          // The user cancelled on Google.
          return c.redirect(entry.returnTo);
        }

        const tokens = await exchangeCode(config, code);
        const user = await fetchUser(tokens.accessToken);
        const account = sessions.saveAccount({
          id: user.sub,
          email: user.email,
          name: user.name,
          picture: user.picture,
          accessToken: tokens.accessToken,
          accessExpiresAt: tokens.accessExpiresAt,
          refreshToken: tokens.refreshToken,
        });
        tools.setCookie(c, sessions.create(account.id));
        console.log(`Signed in: ${user.email}`);
        return c.redirect(entry.returnTo);
      })

      .get('/me', tools.optional, (c) => {
        const account = c.get('account');
        if (!account) return c.json({ error: 'Not signed in' }, 401);
        c.header('Cache-Control', 'no-store');
        return c.json(toMe(account));
      })

      .post('/logout', tools.required, async (c) => {
        const last = sessions.delete(c.get('session').id);
        tools.clearCookie(c);
        // Other displays may still use this account; revoke only with the last one.
        if (last && last.accessToken !== LOCAL_TOKEN) {
          await revokeToken(last.refreshToken ?? last.accessToken);
        }
        return c.body(null, 204);
      })

      /*
       * Linking a display. A home-screen web app on iOS has its own cookies, and
       * Google's sign-in page opens outside it, so the display shows a code
       * and someone signed in elsewhere approves it.
       */
      .post('/pair', (c) => {
        makeRoom(pairings);
        const pairId = randomBytes(32).toString('base64url');
        const used = new Set([...pairings.values()].map((p) => p.code));
        let code = newPairCode();
        while (used.has(code)) code = newPairCode();
        const expires = Date.now() + PAIR_TTL;
        pairings.set(pairId, { code, expires });
        return c.json({ pairId, code, expiresAt: expires } satisfies PairStart);
      })

      /** The display polls this; once approved, it gets its own session cookie. */
      .get('/pair/:pairId', (c) => {
        const pairId = c.req.param('pairId');
        const pairing = pairings.get(pairId);
        c.header('Cache-Control', 'no-store');
        if (!pairing || pairing.expires < Date.now()) {
          pairings.delete(pairId);
          return c.json({ status: 'expired' } satisfies PairStatus);
        }
        if (!pairing.accountId) {
          return c.json({ status: 'pending' } satisfies PairStatus);
        }
        pairings.delete(pairId);
        tools.setCookie(c, sessions.create(pairing.accountId));
        return c.json({ status: 'approved' } satisfies PairStatus);
      })

      .post('/pair/approve', tools.required, json(pairApproveSchema), (c) => {
        const { code } = c.req.valid('json');
        const pairing = [...pairings.values()].find(
          (p) => p.code === code && p.expires >= Date.now() && !p.accountId
        );
        if (!pairing) {
          throw new HttpError(
            404,
            'No display is showing that code. Check it, or get a new one on the display.'
          );
        }
        pairing.accountId = c.get('account').id;
        console.log(`Linked a display: ${c.get('account').email}`);
        return c.body(null, 204);
      })
  );
}
