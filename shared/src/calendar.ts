import { z } from 'zod';

export type Me = {
  id: string;
  email: string;
  name?: string;
  picture?: string;
};

/** One entry of the user's Google calendar list. */
export type CalendarInfo = {
  id: string;
  name: string;
  backgroundColor: string;
  foregroundColor: string;
  primary: boolean;
  /** Checked in Google Calendar's own sidebar. */
  selected: boolean;
  /** Hidden from Google Calendar's sidebar list. */
  hidden: boolean;
};

/**
 * A single event (recurring events are expanded). All-day events carry dates
 * (`YYYY-MM-DD`, end exclusive) so no time zone can move them a day; timed
 * events carry ISO date-times with an offset.
 */
export type EventDto = {
  id: string;
  calendarId: string;
  title: string;
  allDay: boolean;
  start: string;
  end: string;
  location?: string;
  description?: string;
  /** The event's own color, if it was given one in Google. */
  color?: string;
};

/** The range of events to load, as ISO date-times. */
export const eventsQuerySchema = z
  .object({
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
  })
  .refine((q) => Date.parse(q.start) < Date.parse(q.end), {
    message: 'start must be before end',
  })
  .refine(
    (q) => Date.parse(q.end) - Date.parse(q.start) <= 62 * 24 * 60 * 60 * 1000,
    { message: 'At most 62 days at a time' }
  );
