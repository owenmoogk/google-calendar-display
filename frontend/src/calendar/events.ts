import type { CalendarInfo, EventDto } from '@gcal/shared';

import { parseDateOnly } from './dates';

/** An event ready to draw. */
export type DisplayEvent = {
  key: string;
  title: string;
  start: Date;
  /** Exclusive. For all-day events, midnight after the last day. */
  end: Date;
  allDay: boolean;
  /** Drawn in the all-day row / as a bar: all-day, or timed and 24h or longer. */
  spansDays: boolean;
  color: string;
  textColor: string;
  calendarName: string;
  location?: string;
  description?: string;
};

const DAY = 24 * 60 * 60 * 1000;

/** Black or white, whichever reads better on `hexColor`. */
export function readableTextColor(hexColor: string) {
  let hex = hexColor.replace('#', '');
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (hex.length !== 6) return '#ffffff';
  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.62 ? '#202124' : '#ffffff';
}

export function toDisplayEvent(
  event: EventDto,
  calendar: CalendarInfo
): DisplayEvent | null {
  const start = event.allDay
    ? parseDateOnly(event.start)
    : new Date(event.start);
  let end = event.allDay ? parseDateOnly(event.end) : new Date(event.end);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
  if (end <= start) end = new Date(start.getTime() + (event.allDay ? DAY : 0));

  const color = event.color ?? calendar.backgroundColor;
  return {
    key: `${calendar.id}|${event.id}`,
    title: event.title,
    start,
    end,
    allDay: event.allDay,
    spansDays: event.allDay || end.getTime() - start.getTime() >= DAY,
    color,
    textColor: event.color
      ? readableTextColor(color)
      : calendar.foregroundColor || readableTextColor(color),
    calendarName: calendar.name,
    location: event.location,
    description: event.description,
  };
}

/** All-day first, then by start, longer first: the order Google draws them in. */
export function compareEvents(a: DisplayEvent, b: DisplayEvent) {
  if (a.spansDays !== b.spansDays) return a.spansDays ? -1 : 1;
  return (
    a.start.getTime() - b.start.getTime() ||
    b.end.getTime() - a.end.getTime() ||
    a.title.localeCompare(b.title)
  );
}

/** Google descriptions are HTML; this keeps the text and line breaks only. */
export function descriptionText(html: string) {
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n');
  const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}
