import { format, isSameDay, isSameMonth } from 'date-fns';
import { useEffect, useMemo, useRef, useState } from 'react';

import { formatTime } from '@calendar/dates';
import type { DisplayEvent } from '@calendar/events';
import { packBars } from '@calendar/layout';
import { fitLanes } from '@calendar/overflow';
import type { Settings } from '@global/settings';

import classes from './Display.module.css';
import { MoreLink, barStyle } from './EventChip';

const LANE = 1.5;
/** Day number row at the top of each cell, in em. */
const HEAD = 1.9;

/**
 * How many event lanes fit in a week row. Measured on resize and rotation
 * (iOS 12 has no ResizeObserver).
 */
function useLanesThatFit(layoutKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [lanes, setLanes] = useState(3);

  useEffect(() => {
    const measure = () => {
      const row = ref.current;
      if (!row) return;
      const em = parseFloat(window.getComputedStyle(row).fontSize) || 16;
      const fit = Math.floor((row.clientHeight / em - HEAD - 0.2) / LANE);
      setLanes(Math.max(1, fit));
    };
    measure();
    const later = () => window.setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', later);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', later);
    };
  }, [layoutKey]);

  return { ref, lanes };
}

/** Two weeks and month: a row per week, events stacked in each day. */
export function MonthGrid(props: {
  days: Date[];
  /** Days outside this month are dimmed (month view only). */
  month?: Date;
  events: DisplayEvent[];
  now: Date;
  settings: Settings;
  onSelect: (event: DisplayEvent) => void;
  onDay: (day: Date) => void;
}) {
  const { days, month, events, now, settings, onSelect, onDay } = props;
  const weeks = useMemo(() => {
    const list: Date[][] = [];
    for (let index = 0; index < days.length; index += 7) {
      list.push(days.slice(index, index + 7));
    }
    return list;
  }, [days]);
  const { ref, lanes } = useLanesThatFit(
    `${String(weeks.length)}|${settings.textSize}`
  );

  const packedWeeks = useMemo(
    () =>
      weeks.map((week) => {
        const packed = packBars(events, week);
        return fitLanes(packed.bars, packed.laneCount, lanes, 7);
      }),
    [weeks, events, lanes]
  );

  return (
    <div className={classes.monthGrid}>
      <div className={classes.weekdayRow}>
        {weeks[0]?.map((day) => (
          <div key={day.getDay()} className={classes.weekdayName}>
            {format(day, 'EEE')}
          </div>
        ))}
      </div>
      {weeks.map((week, weekIndex) => {
        const packed = packedWeeks[weekIndex];
        return (
          <div
            key={week[0].getTime()}
            className={classes.weekRow}
            ref={weekIndex === 0 ? ref : undefined}
          >
            <div className={classes.weekCells}>
              {week.map((day) => (
                <div
                  role="button"
                  key={day.getTime()}
                  className={`${classes.dayCell} ${month && !isSameMonth(day, month) ? classes.otherMonth : ''} ${isSameDay(day, now) ? classes.today : ''}`}
                  onClick={() => onDay(day)}
                >
                  <span className={classes.dayNumber}>
                    {day.getDate() === 1
                      ? format(day, 'MMM d')
                      : format(day, 'd')}
                  </span>
                </div>
              ))}
            </div>
            <div
              className={classes.weekBars}
              style={{ top: `${String(HEAD)}em` }}
            >
              {packed.visible.map((bar) => {
                const { event } = bar;
                const past = event.end <= now ? classes.past : '';
                if (event.spansDays) {
                  return (
                    <button
                      type="button"
                      key={event.key}
                      className={`${classes.bar} ${bar.continuesBefore ? classes.cutLeft : ''} ${bar.continuesAfter ? classes.cutRight : ''} ${past}`}
                      style={{
                        ...barStyle(bar, 7, LANE),
                        backgroundColor: event.color,
                        color: event.textColor,
                      }}
                      onClick={() => onSelect(event)}
                    >
                      <span className={classes.barText}>
                        {!event.allDay && !bar.continuesBefore && (
                          <b>{formatTime(event.start, settings.clock24h)} </b>
                        )}
                        {event.title}
                      </span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    key={event.key}
                    className={`${classes.dotEvent} ${past}`}
                    style={barStyle(bar, 7, LANE)}
                    onClick={() => onSelect(event)}
                  >
                    <span
                      className={classes.dot}
                      style={{ backgroundColor: event.color }}
                    />
                    <span className={classes.barText}>
                      <span className={classes.dotTime}>
                        {formatTime(event.start, settings.clock24h)}
                      </span>{' '}
                      {event.title}
                    </span>
                  </button>
                );
              })}
              {packed.more.map(
                (count, col) =>
                  count > 0 && (
                    <MoreLink
                      key={col}
                      count={count}
                      col={col}
                      columns={7}
                      lane={packed.lanes - 1}
                      laneHeight={LANE}
                      onClick={() => onDay(week[col])}
                    />
                  )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
