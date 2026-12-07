import { parseResponse } from 'hono/client';

import { client } from './client';

export async function listCalendars() {
  return parseResponse(client.api.calendars.$get());
}

export async function listEvents(
  calendarId: string,
  range: { start: Date; end: Date }
) {
  return parseResponse(
    client.api.events.$get({
      query: {
        calendarId,
        start: range.start.toISOString(),
        end: range.end.toISOString(),
      },
    })
  );
}
