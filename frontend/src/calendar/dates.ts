import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isSameYear,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import type { ViewName } from '@global/settings';

/** Weeks run Sunday to Saturday. */
const WEEK = { weekStartsOn: 0 } as const;

export type Range = { start: Date; end: Date };

/** The days a view shows around `anchor` (end exclusive, local midnight). */
export function viewRange(view: ViewName, anchor: Date): Range {
  const day = startOfDay(anchor);
  switch (view) {
    case 'day':
      return { start: day, end: addDays(day, 1) };
    case 'week': {
      const start = startOfWeek(day, WEEK);
      return { start, end: addDays(start, 7) };
    }
    case 'upcoming': {
      // Yesterday, today and the five days after.
      const start = addDays(day, -1);
      return { start, end: addDays(start, 7) };
    }
    case 'twoWeeks': {
      const start = startOfWeek(day, WEEK);
      return { start, end: addDays(start, 14) };
    }
    case 'month':
      return {
        start: startOfWeek(startOfMonth(day), WEEK),
        end: addDays(endOfWeek(endOfMonth(day), WEEK), 1),
      };
  }
}

/** The anchor one page forward (1) or back (-1). */
export function stepAnchor(view: ViewName, anchor: Date, direction: 1 | -1) {
  switch (view) {
    case 'day':
      return addDays(anchor, direction);
    case 'week':
    case 'upcoming':
      return addDays(anchor, 7 * direction);
    case 'twoWeeks':
      return addDays(anchor, 14 * direction);
    case 'month':
      return addMonths(startOfMonth(anchor), direction);
  }
}

export function daysOf(range: Range) {
  const count = differenceInCalendarDays(range.end, range.start);
  return Array.from({ length: count }, (_, index) =>
    addDays(range.start, index)
  );
}

/** "Monday, December 7", "Dec 6 – 12, 2026", "December 2026", ... */
export function viewTitle(view: ViewName, range: Range, anchor: Date) {
  if (view === 'day') return format(anchor, 'EEEE, MMMM d');
  if (view === 'month') return format(anchor, 'MMMM yyyy');
  const last = addDays(range.end, -1);
  if (isSameMonth(range.start, last)) {
    return `${format(range.start, 'MMM d')} – ${format(last, 'd, yyyy')}`;
  }
  if (isSameYear(range.start, last)) {
    return `${format(range.start, 'MMM d')} – ${format(last, 'MMM d, yyyy')}`;
  }
  return `${format(range.start, 'MMM d, yyyy')} – ${format(last, 'MMM d, yyyy')}`;
}

/** Google-style short times: "9am", "9:30am", or "09:30". */
export function formatTime(date: Date, clock24h: boolean) {
  if (clock24h) return format(date, 'HH:mm');
  return format(date, date.getMinutes() === 0 ? 'ha' : 'h:mma').toLowerCase();
}

export function formatHour(hour: number, clock24h: boolean) {
  if (clock24h) return `${String(hour % 24).padStart(2, '0')}:00`;
  const h = hour % 24;
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${String(h)} AM` : `${String(h - 12)} PM`;
}

/** Local date from Google's all-day `YYYY-MM-DD` (never parsed as UTC). */
export function parseDateOnly(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function dayKey(date: Date) {
  return format(date, 'yyyy-MM-dd');
}
