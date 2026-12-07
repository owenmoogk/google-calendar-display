import { addDays, differenceInCalendarDays } from 'date-fns';

import type { DisplayEvent } from './events';

/* ---------- bars across days (all-day row, month weeks) ---------- */

export type Bar = {
  event: DisplayEvent;
  /** First and last+1 column among the days shown. */
  startCol: number;
  endCol: number;
  lane: number;
  /** The event goes on past the edges of the days shown. */
  continuesBefore: boolean;
  continuesAfter: boolean;
};

/** The columns of `days` an event covers, or null if none. */
function columnsOf(event: DisplayEvent, days: Date[]) {
  const first = days[0];
  // The last moment of the event, so an event ending at midnight doesn't spill over.
  const last = new Date(event.end.getTime() - 1);
  const startCol = differenceInCalendarDays(event.start, first);
  // Timed events under a day (even past midnight) sit on their start day.
  const endCol = event.spansDays
    ? differenceInCalendarDays(last, first) + 1
    : startCol + 1;
  if (endCol <= 0 || startCol >= days.length) return null;
  return {
    startCol: Math.max(0, startCol),
    endCol: Math.min(days.length, endCol),
    continuesBefore: startCol < 0,
    continuesAfter: endCol > days.length,
  };
}

/**
 * Stacks events into lanes so none overlap, in the given order (pass them
 * sorted with compareEvents so longer, all-day events get the top lanes).
 */
export function packBars(events: DisplayEvent[], days: Date[]) {
  const laneEnds: number[] = [];
  const bars: Bar[] = [];
  for (const event of events) {
    const cols = columnsOf(event, days);
    if (!cols) continue;
    let lane = laneEnds.findIndex((end) => end <= cols.startCol);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = cols.endCol;
    bars.push({ event, lane, ...cols });
  }
  return { bars, laneCount: laneEnds.length };
}

/* ---------- timed events in one day column ---------- */

export type Block = {
  event: DisplayEvent;
  /** Percent of the column's height. */
  top: number;
  height: number;
  /** Side-by-side position among overlapping events. */
  col: number;
  cols: number;
  /** Starts above / ends below the hours shown. */
  cutTop: boolean;
  cutBottom: boolean;
};

/**
 * Places a day's timed events in the visible hours. Events outside them are
 * squeezed against the top or bottom edge rather than dropped, and very
 * short events get a minimum height so their title fits.
 */
export function layoutDay(
  events: DisplayEvent[],
  day: Date,
  hours: { start: number; end: number },
  minMinutes: number
) {
  const dayStart = day.getTime();
  const dayEnd = addDays(day, 1).getTime();
  const viewStart = dayStart + hours.start * 60 * 60 * 1000;
  const total = (hours.end - hours.start) * 60;
  const minutes = (time: number) => (time - viewStart) / 60_000;

  const placed = events.flatMap((event) => {
    const segStart = Math.max(event.start.getTime(), dayStart);
    const segEnd = Math.min(event.end.getTime(), dayEnd);
    if (segEnd <= segStart && event.end > event.start) return [];
    if (event.start.getTime() >= dayEnd || event.end.getTime() < dayStart) {
      return [];
    }
    const rawStart = minutes(segStart);
    const rawEnd = minutes(segEnd);
    let start = Math.min(Math.max(rawStart, 0), total);
    let end = Math.min(Math.max(rawEnd, 0), total);
    if (end - start < minMinutes) {
      if (start + minMinutes <= total) end = start + minMinutes;
      else start = Math.max(0, total - minMinutes);
    }
    return [
      { event, start, end, cutTop: rawStart < 0, cutBottom: rawEnd > total },
    ];
  });

  placed.sort((a, b) => a.start - b.start || b.end - a.end);

  const blocks: Block[] = [];
  let cluster: { item: (typeof placed)[number]; col: number }[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    for (const { item, col } of cluster) {
      blocks.push({
        event: item.event,
        top: (item.start / total) * 100,
        height: ((item.end - item.start) / total) * 100,
        col,
        cols: columnEnds.length,
        cutTop: item.cutTop,
        cutBottom: item.cutBottom,
      });
    }
    cluster = [];
    columnEnds = [];
  };

  for (const item of placed) {
    if (item.start >= clusterEnd) flush();
    let col = columnEnds.findIndex((end) => end <= item.start);
    if (col === -1) {
      col = columnEnds.length;
      columnEnds.push(0);
    }
    columnEnds[col] = item.end;
    cluster.push({ item, col });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();
  return blocks;
}
