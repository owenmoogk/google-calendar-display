import type { CalendarInfo, EventDto } from '@gcal/shared';
import { z } from 'zod';

import { googleApi } from '../auth/google';

const API = 'https://www.googleapis.com/calendar/v3';

const calendarListSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        summary: z.string().optional(),
        summaryOverride: z.string().optional(),
        backgroundColor: z.string().optional(),
        foregroundColor: z.string().optional(),
        primary: z.boolean().optional(),
        selected: z.boolean().optional(),
        hidden: z.boolean().optional(),
      })
    )
    .default([]),
  nextPageToken: z.string().optional(),
});

/** Every calendar in the user's list, including ones hidden in Google's sidebar. */
export async function listCalendars(token: string) {
  const calendars: CalendarInfo[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      maxResults: '250',
      showHidden: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await googleApi(
      token,
      `${API}/users/me/calendarList?${params.toString()}`
    );
    const page = calendarListSchema.parse(await res.json());
    for (const item of page.items) {
      calendars.push({
        id: item.id,
        name: item.summaryOverride ?? item.summary ?? item.id,
        backgroundColor: item.backgroundColor ?? '#4285f4',
        foregroundColor: item.foregroundColor ?? '#ffffff',
        primary: item.primary ?? false,
        selected: item.selected ?? false,
        hidden: item.hidden ?? false,
      });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  // Primary first, then Google's order otherwise.
  return calendars.sort((a, b) => Number(b.primary) - Number(a.primary));
}

const eventTimeSchema = z
  .object({ date: z.string().optional(), dateTime: z.string().optional() })
  .optional();

const eventsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        status: z.string().optional(),
        summary: z.string().optional(),
        location: z.string().optional(),
        description: z.string().optional(),
        colorId: z.string().optional(),
        start: eventTimeSchema,
        end: eventTimeSchema,
      })
    )
    .default([]),
  nextPageToken: z.string().optional(),
});

const colorsSchema = z.object({
  event: z.record(
    z.string(),
    z.object({ background: z.string(), foreground: z.string() })
  ),
});

let eventColors: { map: Map<string, string>; expires: number } | undefined;

/** Google's palette for events given their own color (the same for everyone). */
async function getEventColors(token: string) {
  if (eventColors && eventColors.expires > Date.now()) return eventColors.map;
  const res = await googleApi(token, `${API}/colors`);
  const { event } = colorsSchema.parse(await res.json());
  const map = new Map(
    Object.entries(event).map(([id, color]) => [id, color.background])
  );
  eventColors = { map, expires: Date.now() + 24 * 60 * 60 * 1000 };
  return map;
}

/** One calendar's events in a range, recurring events expanded. */
export async function listEvents(
  token: string,
  calendarId: string,
  range: { start: string; end: string }
) {
  const colors = await getEventColors(token);
  const events: EventDto[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      timeMin: range.start,
      timeMax: range.end,
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '2500',
      fields:
        'nextPageToken,items(id,status,summary,location,description,colorId,start,end)',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await googleApi(
      token,
      `${API}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`
    );
    const page = eventsSchema.parse(await res.json());
    for (const item of page.items) {
      if (item.status === 'cancelled') continue;
      const allDay = Boolean(item.start?.date);
      const start = allDay ? item.start?.date : item.start?.dateTime;
      const end = allDay ? item.end?.date : item.end?.dateTime;
      if (!start || !end) continue;
      events.push({
        id: item.id,
        calendarId,
        // Calendars shared as free/busy only have no titles.
        title: item.summary?.trim() || 'Busy',
        allDay,
        start,
        end,
        location: item.location,
        description: item.description,
        color: item.colorId ? colors.get(item.colorId) : undefined,
      });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return events;
}
