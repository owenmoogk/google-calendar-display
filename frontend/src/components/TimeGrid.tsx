import { format, isSameDay } from 'date-fns';
import { useMemo } from 'react';
import { FiChevronDown, FiChevronUp } from 'react-icons/fi';

import { formatHour, formatTime } from '@calendar/dates';
import type { DisplayEvent } from '@calendar/events';
import { layoutDay, packBars } from '@calendar/layout';
import { fitLanes } from '@calendar/overflow';
import type { Settings } from '@global/settings';

import classes from './Display.module.css';
import { MoreLink, barStyle } from './EventChip';
import { useHourZoom } from './useHourZoom';

const LANE = 1.6;
const MAX_ALL_DAY_LANES = 4;
/** Short events still get this much height, so a title fits. */
const MIN_MINUTES = 25;
const DAY = { start: 0, end: 24 };
const HOUR_MARKS = Array.from({ length: 23 }, (_, index) => index + 1);
const percentOfDay = (hours: number) => `${String((hours / 24) * 100)}%`;

/** Day, week and upcoming: days side by side, hours down the side. */
export function TimeGrid(props: {
  days: Date[];
  events: DisplayEvent[];
  now: Date;
  settings: Settings;
  onSelect: (event: DisplayEvent) => void;
  onDay: (day: Date) => void;
  /** Changing it scrolls and zooms back to the configured hours. */
  resetKey: number;
}) {
  const { days, events, now, settings, onSelect, onDay, resetKey } = props;
  const columns = days.length;
  const zoom = useHourZoom({
    start: settings.startHour,
    span: settings.endHour - settings.startHour,
    resetKey,
  });
  /** One hour, in em of the event text. */
  const hourEm = zoom.hourPx / (zoom.emPx * 0.82);
  // Fewer hour labels when zoomed out, so they don't overlap.
  const labelEvery = zoom.hourPx >= 28 ? 1 : zoom.hourPx >= 15 ? 2 : 3;

  const allDay = useMemo(() => {
    const packed = packBars(
      events.filter((event) => event.spansDays),
      days
    );
    return fitLanes(packed.bars, packed.laneCount, MAX_ALL_DAY_LANES, columns);
  }, [events, days, columns]);

  const blocksByDay = useMemo(() => {
    const timed = events.filter((event) => !event.spansDays);
    return days.map((day) => layoutDay(timed, day, DAY, MIN_MINUTES));
  }, [events, days]);

  /** Per day, the nearest event scrolled off above and below, and how many. */
  const edge = 1 / 60;
  const offscreen = blocksByDay.map((blocks) => {
    const above = blocks.filter(
      (block) =>
        ((block.top + block.height) / 100) * 24 <= zoom.visible.top + edge
    );
    const below = blocks.filter(
      (block) => (block.top / 100) * 24 >= zoom.visible.bottom - edge
    );
    return {
      above: above.length,
      aboveHour: Math.max(...above.map((block) => (block.top / 100) * 24)),
      below: below.length,
      belowHour: Math.min(...below.map((block) => (block.top / 100) * 24)),
    };
  });
  const lead = Math.min(1, (zoom.visible.bottom - zoom.visible.top) * 0.2);
  const nowHours = now.getHours() + now.getMinutes() / 60;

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
        <div
          ref={zoom.viewportRef}
          className={classes.hoursViewport}
          data-scroll
        >
          <div ref={zoom.canvasRef} className={classes.hoursCanvas}>
            <div className={classes.gutter}>
              {HOUR_MARKS.filter((hour) => hour % labelEvery === 0).map(
                (hour) => (
                  <span
                    key={hour}
                    className={classes.hourLabel}
                    style={{ top: percentOfDay(hour) }}
                  >
                    {formatHour(hour, settings.clock24h)}
                  </span>
                )
              )}
            </div>
            {days.map((day, index) => {
              const today = isSameDay(day, now);
              const past = !today && day < now;
              return (
                <div
                  key={day.getTime()}
                  className={`${classes.dayColumn} ${past ? classes.pastDay : ''}`}
                >
                  {HOUR_MARKS.map((hour) => (
                    <div
                      key={hour}
                      className={classes.hourLine}
                      style={{ top: percentOfDay(hour) }}
                    />
                  ))}
                  {blocksByDay[index].map((block) => {
                    const { event } = block;
                    const lines = (block.height / 100) * 24 * hourEm;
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
                        {lines < 2.4 ? (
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
                            {event.location && lines >= 3.6 && (
                              <span className={classes.blockLine}>
                                {event.location}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                  {today && (
                    <div
                      className={classes.nowLine}
                      style={{ top: percentOfDay(nowHours) }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Events scrolled out of view; tapping one scrolls to it. */}
        <div className={classes.offscreenLayer}>
          <div className={classes.gutter} />
          {offscreen.map((day, index) => (
            <div
              key={days[index].getTime()}
              className={classes.offscreenColumn}
            >
              {day.above > 0 && (
                <button
                  type="button"
                  className={`${classes.offscreenMark} ${classes.markAbove}`}
                  onClick={() => zoom.scrollToHour(day.aboveHour - lead)}
                >
                  <FiChevronUp /> {day.above}
                </button>
              )}
              {day.below > 0 && (
                <button
                  type="button"
                  className={`${classes.offscreenMark} ${classes.markBelow}`}
                  onClick={() => zoom.scrollToHour(day.belowHour - lead)}
                >
                  <FiChevronDown /> {day.below}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
