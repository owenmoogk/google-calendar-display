import type { CalendarInfo, EventDto } from '@gcal/shared';
import { useEffect, useMemo, useState } from 'react';

import { listCalendars, listEvents } from '@api/calendars';
import { errorStatus } from '@api/client';

import type { Range } from './dates';
import type { DisplayEvent } from './events';
import { compareEvents, toDisplayEvent } from './events';

export type DataStatus = {
  /** The first load hasn't finished yet. */
  loading: boolean;
  /** When everything last loaded without errors. */
  lastUpdated?: Date;
  /** Names of calendars whose latest refresh failed (their old events stay up). */
  failed: string[];
};

/**
 * The calendar list and the events of the enabled calendars in `range`.
 * Both reload whenever their key changes; a failed reload keeps what was
 * there, so a wifi blip never blanks the wall.
 */
export function useCalendarData(options: {
  range: Range;
  isEnabled: (calendar: CalendarInfo) => boolean;
  eventsKey: number;
  calendarsKey: number;
  onSignedOut: () => void;
}) {
  const { range, isEnabled, eventsKey, calendarsKey, onSignedOut } = options;
  const [calendars, setCalendars] = useState<CalendarInfo[]>();
  const [calendarsFailed, setCalendarsFailed] = useState(false);
  const [events, setEvents] = useState<Record<string, EventDto[]>>({});
  const [status, setStatus] = useState<DataStatus>({
    loading: true,
    failed: [],
  });

  useEffect(() => {
    let cancelled = false;
    listCalendars().then(
      (list) => {
        if (cancelled) return;
        setCalendars(list);
        setCalendarsFailed(false);
      },
      (error: unknown) => {
        if (cancelled) return;
        if (errorStatus(error) === 401) onSignedOut();
        setCalendarsFailed(true);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [calendarsKey, onSignedOut]);

  const enabled = useMemo(
    () => (calendars ?? []).filter(isEnabled),
    [calendars, isEnabled]
  );
  const enabledKey = enabled.map((calendar) => calendar.id).join('\n');
  const startTime = range.start.getTime();
  const endTime = range.end.getTime();

  useEffect(() => {
    if (!calendars) return;
    let cancelled = false;
    const wanted = calendars.filter((calendar) =>
      enabledKey.split('\n').includes(calendar.id)
    );
    const span = { start: new Date(startTime), end: new Date(endTime) };

    void Promise.all(
      wanted.map(async (calendar) => {
        try {
          return {
            calendar,
            events: await listEvents(calendar.id, span),
          };
        } catch (error) {
          if (errorStatus(error) === 401) onSignedOut();
          return { calendar, events: null };
        }
      })
    ).then((results) => {
      if (cancelled) return;
      setEvents((current) => {
        const next: Record<string, EventDto[]> = {};
        for (const { calendar, events: loaded } of results) {
          // A failure keeps that calendar's last events.
          next[calendar.id] =
            loaded ?? (calendar.id in current ? current[calendar.id] : []);
        }
        return next;
      });
      const failed = results
        .filter((result) => result.events === null)
        .map((result) => result.calendar.name);
      setStatus((current) => ({
        loading: false,
        failed,
        lastUpdated: failed.length ? current.lastUpdated : new Date(),
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [calendars, enabledKey, startTime, endTime, eventsKey, onSignedOut]);

  const displayEvents = useMemo(() => {
    const list: DisplayEvent[] = [];
    for (const calendar of enabled) {
      for (const event of events[calendar.id] ?? []) {
        const display = toDisplayEvent(event, calendar);
        if (display) list.push(display);
      }
    }
    return list.sort(compareEvents);
  }, [enabled, events]);

  return {
    calendars,
    events: displayEvents,
    status: {
      ...status,
      loading: status.loading && !calendarsFailed,
      failed: calendarsFailed
        ? ['the calendar list', ...status.failed]
        : status.failed,
    },
  };
}
