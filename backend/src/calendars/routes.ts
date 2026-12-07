import type { CalendarInfo, EventDto } from '@gcal/shared';
import { eventsQuerySchema } from '@gcal/shared';
import { Hono } from 'hono';
import { z } from 'zod';

import type { SessionTools } from '../auth/middleware';
import { LOCAL_TOKEN } from '../auth/middleware';
import type { SessionStore } from '../auth/sessions';
import { GoogleError, query } from '../http';
import { DEV_CALENDARS, devEvents } from './devData';
import { listCalendars, listEvents } from './google';

/** Several displays (and reloads) asking for the same range share one Google call. */
const CACHE_TTL = 60 * 1000;
const MAX_CACHED = 500;

function createCache() {
  const entries = new Map<
    string,
    { expires: number; value: Promise<unknown> }
  >();

  return async function cached<T>(key: string, load: () => Promise<T>) {
    const now = Date.now();
    const hit = entries.get(key);
    if (hit && hit.expires > now) return hit.value as Promise<T>;

    for (const [k, entry] of entries) {
      if (entry.expires <= now) entries.delete(k);
    }
    if (entries.size >= MAX_CACHED) {
      entries.delete(entries.keys().next().value ?? '');
    }
    const value = load();
    entries.set(key, { expires: now + CACHE_TTL, value });
    // Failures aren't cached.
    value.catch(() => entries.delete(key));
    return value;
  };
}

const eventsQuery = eventsQuerySchema.and(
  z.object({ calendarId: z.string().min(1).max(1024) })
);

export function calendarRoutes(tools: SessionTools, sessions: SessionStore) {
  const cache = createCache();

  /**
   * Cached Google calls. If Google rejects the token, the account is dropped,
   * so the display goes back to its sign-in screen instead of retrying forever.
   */
  const cached = async <T>(
    accountId: string,
    key: string,
    load: () => Promise<T>
  ) => {
    try {
      return await cache(`${accountId}|${key}`, load);
    } catch (error) {
      if (error instanceof GoogleError && error.status === 401) {
        sessions.deleteAccount(accountId);
      }
      throw error;
    }
  };

  return (
    new Hono()
      .use(tools.required)

      /** All of the user's calendars. */
      .get('/calendars', async (c) => {
        const account = c.get('account');
        const calendars =
          account.accessToken === LOCAL_TOKEN
            ? DEV_CALENDARS
            : await cached(account.id, 'list', async () =>
                listCalendars(account.accessToken)
              );
        c.header('Cache-Control', 'no-store');
        return c.json<CalendarInfo[]>(calendars);
      })

      /** One calendar's events between start and end (ISO date-times). */
      .get('/events', query(eventsQuery), async (c) => {
        const account = c.get('account');
        const { calendarId, start, end } = c.req.valid('query');
        const events =
          account.accessToken === LOCAL_TOKEN
            ? devEvents(calendarId, { start, end })
            : await cached(
                account.id,
                `${calendarId}|${start}|${end}`,
                async () =>
                  listEvents(account.accessToken, calendarId, { start, end })
              );
        c.header('Cache-Control', 'no-store');
        return c.json<EventDto[]>(events);
      })
  );
}
