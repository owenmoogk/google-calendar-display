import type { CalendarInfo, EventDto } from '@gcal/shared';

/*
 * Made-up calendars for DEV_LOGIN, so the whole app runs without Google.
 * Events repeat by weekday (plus a few one-offs) around whatever range is
 * asked for, in the server's local time zone.
 */

export const DEV_CALENDARS: CalendarInfo[] = [
  {
    id: 'me@example.com',
    name: 'Owen',
    backgroundColor: '#039be5',
    foregroundColor: '#ffffff',
    primary: true,
    selected: true,
    hidden: false,
  },
  {
    id: 'family@group.calendar.google.com',
    name: 'Family',
    backgroundColor: '#33b679',
    foregroundColor: '#ffffff',
    primary: false,
    selected: true,
    hidden: false,
  },
  {
    id: 'work@group.calendar.google.com',
    name: 'Work',
    backgroundColor: '#8e24aa',
    foregroundColor: '#ffffff',
    primary: false,
    selected: true,
    hidden: false,
  },
  {
    id: 'kids@group.calendar.google.com',
    name: "Kids' activities",
    backgroundColor: '#f4511e',
    foregroundColor: '#ffffff',
    primary: false,
    selected: true,
    hidden: false,
  },
  {
    id: 'en.canadian#holiday@group.v.calendar.google.com',
    name: 'Holidays in Canada',
    backgroundColor: '#0b8043',
    foregroundColor: '#ffffff',
    primary: false,
    selected: false,
    hidden: false,
  },
];

type Rule = {
  calendarId: string;
  title: string;
  /** 0 = Sunday */
  weekdays: number[];
  /** Hours as decimals, e.g. 9.5 = 9:30; omitted for all-day. */
  from?: number;
  to?: number;
  /** All-day length in days. */
  days?: number;
  /** Only every nth week. */
  everyWeeks?: number;
  location?: string;
  color?: string;
};

const RULES: Rule[] = [
  {
    calendarId: 'me@example.com',
    title: 'Gym',
    weekdays: [1, 3, 5],
    from: 6.5,
    to: 7.5,
    location: 'YMCA',
  },
  {
    calendarId: 'work@group.calendar.google.com',
    title: 'Standup',
    weekdays: [1, 2, 3, 4, 5],
    from: 9.5,
    to: 9.75,
  },
  {
    calendarId: 'work@group.calendar.google.com',
    title: 'Design review',
    weekdays: [2],
    from: 10,
    to: 11.5,
    location: 'Room 4B',
  },
  {
    calendarId: 'work@group.calendar.google.com',
    title: '1:1 with Sam',
    weekdays: [4],
    from: 14,
    to: 14.5,
  },
  {
    calendarId: 'me@example.com',
    title: 'Lunch with Alex',
    weekdays: [3],
    from: 12,
    to: 13,
    location: 'Café Nero',
    color: '#e67c73',
  },
  {
    calendarId: 'kids@group.calendar.google.com',
    title: 'Soccer practice',
    weekdays: [2, 4],
    from: 17,
    to: 18.5,
    location: 'Riverside Park field 2',
  },
  {
    calendarId: 'kids@group.calendar.google.com',
    title: 'Piano lesson',
    weekdays: [1],
    from: 16,
    to: 16.75,
  },
  {
    calendarId: 'kids@group.calendar.google.com',
    title: 'Swim meet',
    weekdays: [6],
    from: 9,
    to: 12,
    everyWeeks: 2,
    location: 'Aquatic Centre',
  },
  {
    calendarId: 'family@group.calendar.google.com',
    title: 'Family dinner at Grandma’s',
    weekdays: [0],
    from: 17.5,
    to: 20,
  },
  {
    calendarId: 'family@group.calendar.google.com',
    title: 'Garbage + recycling',
    weekdays: [3],
    days: 1,
  },
  {
    calendarId: 'family@group.calendar.google.com',
    title: 'Groceries',
    weekdays: [6],
    from: 10,
    to: 11,
  },
  {
    calendarId: 'family@group.calendar.google.com',
    title: 'Movie night',
    weekdays: [5],
    from: 19,
    to: 21.5,
  },
  {
    calendarId: 'me@example.com',
    title: 'Dentist',
    weekdays: [2],
    from: 10.5,
    to: 11.25,
    everyWeeks: 3,
    location: 'Main St Dental',
  },
  {
    calendarId: 'family@group.calendar.google.com',
    title: 'Cottage weekend',
    weekdays: [5],
    days: 3,
    everyWeeks: 4,
  },
  {
    calendarId: 'work@group.calendar.google.com',
    title: 'Conference',
    weekdays: [1],
    days: 2,
    everyWeeks: 5,
  },
  {
    calendarId: 'en.canadian#holiday@group.v.calendar.google.com',
    title: 'Stat holiday',
    weekdays: [1],
    days: 1,
    everyWeeks: 6,
  },
  {
    calendarId: 'me@example.com',
    title: 'Late flight home',
    weekdays: [4],
    from: 22,
    to: 25.5,
    everyWeeks: 3,
  },
];

const DAY = 24 * 60 * 60 * 1000;

function dateKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${String(y)}-${m}-${d}`;
}

function atHour(day: Date, hours: number) {
  const date = new Date(day);
  date.setHours(0, 0, 0, 0);
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

export function devEvents(
  calendarId: string,
  range: { start: string; end: string }
) {
  const rangeStart = new Date(range.start);
  const rangeEnd = new Date(range.end);
  const events: EventDto[] = [];

  // Start a few days early, so multi-day events that began before still show.
  const day = new Date(rangeStart.getTime() - 5 * DAY);
  day.setHours(0, 0, 0, 0);
  for (; day < rangeEnd; day.setDate(day.getDate() + 1)) {
    const week = Math.floor(day.getTime() / (7 * DAY));
    for (const [index, rule] of RULES.entries()) {
      if (rule.calendarId !== calendarId) continue;
      if (!rule.weekdays.includes(day.getDay())) continue;
      if (rule.everyWeeks && week % rule.everyWeeks !== 0) continue;

      const base = {
        id: `${String(index)}-${dateKey(day)}`,
        calendarId,
        title: rule.title,
        location: rule.location,
        description:
          rule.location !== undefined
            ? `Made-up event for local development.\nhttps://example.com/details`
            : undefined,
        color: rule.color,
      };
      if (rule.from === undefined || rule.to === undefined) {
        const end = new Date(day);
        end.setDate(end.getDate() + (rule.days ?? 1));
        if (end <= rangeStart) continue;
        events.push({
          ...base,
          allDay: true,
          start: dateKey(day),
          end: dateKey(end),
        });
      } else {
        const start = atHour(day, rule.from);
        const end = atHour(day, rule.to);
        if (end <= rangeStart || start >= rangeEnd) continue;
        events.push({
          ...base,
          allDay: false,
          start: start.toISOString(),
          end: end.toISOString(),
        });
      }
    }
  }
  return events;
}
