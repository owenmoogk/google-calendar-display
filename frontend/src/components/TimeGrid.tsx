import { format, isSameDay } from 'date-fns';
import { useMemo } from 'react';

import { formatHour, formatTime } from '@calendar/dates';
import type { DisplayEvent } from '@calendar/events';
import { layoutDay, packBars } from '@calendar/layout';
import { fitLanes } from '@calendar/overflow';
import type { Settings } from '@global/settings';

import classes from './Display.module.css';
import { MoreLink, barStyle } from './EventChip';

const LANE = 1.6;
const MAX_ALL_DAY_LANES = 4;
/** Short events still get this much height, so a title fits. */
const MIN_MINUTES = 25;

/** Day, week and upcoming: days side by side, hours down the side. */
export function TimeGrid(props: {
  days: Date[];
  events: DisplayEvent[];
  now: Date;
  settings: Settings;
  onSelect: (event: DisplayEvent) => void;
  onDay: (day: Date) => void;
}) {
  const { days, events, now, settings, onSelect, onDay } = props;
  const { startHour, endHour } = settings;
  const hours = useMemo(
    () => ({ start: startHour, end: endHour }),
    [startHour, endHour]
  );
  const totalMinutes = (hours.end - hours.start) * 60;
  const columns = days.length;

  const allDay = useMemo(() => {
    const packed = packBars(
      events.filter((event) => event.spansDays),
      days
    );
    return fitLanes(packed.bars, packed.laneCount, MAX_ALL_DAY_LANES, columns);
  }, [events, days, columns]);

  const blocksByDay = useMemo(() => {
    const timed = events.filter((event) => !event.spansDays);
    return days.map((day) => layoutDay(timed, day, hours, MIN_MINUTES));
  }, [events, days, hours]);

  const hourMarks = Array.from(
    { length: hours.end - hours.start },
    (_, index) => hours.start + index
  );
  const nowMinutes = (now.getHours() - hours.start) * 60 + now.getMinutes();
  const showNow = nowMinutes >= 0 && nowMinutes <= totalMinutes;

  return (
    <div className={classes.timeGrid}>
      <div className={classes.dayHeads}>
        <div className={classes.gutter} />
        {days.map((day) => {
          const today = isSameDay(day, now);
          return (
            <button
              type="button"
              key={day.getTime()}
              className={`${classes.dayHead} ${today ? classes.today : ''}`}
              onClick={() => onDay(day)}
            >
              <span className={classes.weekday}>{format(day, 'EEE')}</span>
              <span className={classes.dayNumber}>{format(day, 'd')}</span>
            </button>
          );
        })}
      </div>

      {allDay.lanes > 0 && (
        <div className={classes.allDayRow}>
          <div className={classes.gutter} />
          <div
            className={classes.barArea}
            style={{ height: `${String(allDay.lanes * LANE + 0.3)}em` }}
          >
            {allDay.visible.map((bar) => (
              <button
                type="button"
                key={bar.event.key}
                className={`${classes.bar} ${bar.continuesBefore ? classes.cutLeft : ''} ${bar.continuesAfter ? classes.cutRight : ''} ${bar.event.end <= now ? classes.past : ''}`}
                style={{
                  ...barStyle(bar, columns, LANE),
                  backgroundColor: bar.event.color,
                  color: bar.event.textColor,
                }}
                onClick={() => onSelect(bar.event)}
              >
                <span className={classes.barText}>
                  {!bar.event.allDay && (
                    <b>{formatTime(bar.event.start, settings.clock24h)} </b>
                  )}
                  {bar.event.title}
                </span>
              </button>
            ))}
            {allDay.more.map(
              (count, col) =>
                count > 0 && (
                  <MoreLink
                    key={col}
                    count={count}
                    col={col}
                    columns={columns}
                    lane={allDay.lanes - 1}
                    laneHeight={LANE}
                    onClick={() => onDay(days[col])}
                  />
                )
            )}
          </div>
        </div>
      )}

      <div className={classes.hoursBody}>
        <div className={classes.gutter}>
          {hourMarks.slice(1).map((hour) => (
            <span
              key={hour}
              className={classes.hourLabel}
              style={{
                top: `${String(((hour - hours.start) / (hours.end - hours.start)) * 100)}%`,
              }}
            >
              {formatHour(hour, settings.clock24h)}
            </span>
          ))}
        </div>
        {days.map((day, index) => {
          const today = isSameDay(day, now);
          const past = !today && day < now;
          return (
            <div
              key={day.getTime()}
              className={`${classes.dayColumn} ${past ? classes.pastDay : ''}`}
            >
              {hourMarks.slice(1).map((hour) => (
                <div
                  key={hour}
                  className={classes.hourLine}
                  style={{
                    top: `${String(((hour - hours.start) / (hours.end - hours.start)) * 100)}%`,
                  }}
                />
              ))}
              {blocksByDay[index].map((block) => {
                const { event } = block;
                const minutes = (block.height / 100) * totalMinutes;
                const time =
                  block.cutTop && event.start < day
                    ? `until ${formatTime(event.end, settings.clock24h)}`
                    : `${formatTime(event.start, settings.clock24h)} – ${formatTime(event.end, settings.clock24h)}`;
                return (
                  <button
                    type="button"
                    key={event.key}
                    className={`${classes.block} ${event.end <= now ? classes.past : ''} ${block.cutTop ? classes.cutTop : ''} ${block.cutBottom ? classes.cutBottom : ''}`}
                    style={{
                      top: `${String(block.top)}%`,
                      height: `${String(block.height)}%`,
                      left: `${String((block.col / block.cols) * 100)}%`,
                      width: `${String(100 / block.cols)}%`,
                      backgroundColor: event.color,
                      color: event.textColor,
                    }}
                    onClick={() => onSelect(event)}
                  >
                    {minutes < 50 ? (
                      <span className={classes.blockLine}>
                        <b>{event.title}</b>,{' '}
                        {formatTime(event.start, settings.clock24h)}
                      </span>
                    ) : (
                      <>
                        <span className={classes.blockTitle}>
                          {event.title}
                        </span>
                        <span className={classes.blockLine}>{time}</span>
                        {event.location && minutes >= 80 && (
                          <span className={classes.blockLine}>
                            {event.location}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
              {today && showNow && (
                <div
                  className={classes.nowLine}
                  style={{
                    top: `${String((nowMinutes / totalMinutes) * 100)}%`,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
