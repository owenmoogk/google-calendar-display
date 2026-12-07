import type { CalendarInfo } from '@gcal/shared';
import { format } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FiChevronLeft,
  FiChevronRight,
  FiMaximize,
  FiMinimize,
  FiSettings,
} from 'react-icons/fi';

import {
  dayKey,
  daysOf,
  formatTime,
  parseDateOnly,
  stepAnchor,
  viewRange,
  viewTitle,
} from '@calendar/dates';
import type { DisplayEvent } from '@calendar/events';
import { useCalendarData } from '@calendar/useCalendarData';
import {
  useFullscreen,
  useIdle,
  useNightlyReload,
  useNow,
  useTicker,
} from '@global/kiosk';
import { useSwipe } from '@global/gestures';
import { useSession } from '@global/session';
import type { Settings, ViewName } from '@global/settings';
import { VIEWS } from '@global/settings';

import classes from './Display.module.css';
import { EventPopup } from './EventPopup';
import { MonthGrid } from './MonthGrid';
import { SettingsPanel } from './SettingsPanel';
import { TimeGrid } from './TimeGrid';

/** Buttons fade after this long without a touch. */
const HIDE_AFTER = 30_000;
/** Then, after this long, the display goes back to today and its own view. */
const RESET_AFTER = 2 * 60_000;

export function CalendarDisplay(props: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
}) {
  const { settings, update } = props;
  const { signedOut } = useSession();
  const now = useNow();
  useNightlyReload(now);
  const fullscreen = useFullscreen();

  /** null follows today, so the display moves on by itself at midnight. */
  const [anchor, setAnchor] = useState<Date | null>(null);
  /** A day opened by tapping it, until the display resets. */
  const [viewOverride, setViewOverride] = useState<ViewName | null>(null);
  const [selected, setSelected] = useState<DisplayEvent | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Bumped to scroll and zoom the hours back to the configured ones. */
  const [resetKey, setResetKey] = useState(0);

  const idle = useIdle(HIDE_AFTER);
  const longIdle = useIdle(RESET_AFTER);
  const [veiled, setVeiled] = useState(false);
  useEffect(() => {
    if (idle && settings.autoHide && !settingsOpen && !selected) {
      setVeiled(true);
    }
  }, [idle, settings.autoHide, settingsOpen, selected]);
  useEffect(() => {
    if (!longIdle) return;
    setAnchor(null);
    setViewOverride(null);
    setSelected(null);
    setSettingsOpen(false);
    setResetKey((key) => key + 1);
  }, [longIdle]);

  const view = viewOverride ?? settings.view;
  const shown = anchor ?? now;
  const shownKey = dayKey(shown);
  // Keyed by the day, so it changes at midnight rather than every minute.
  const range = useMemo(
    () => viewRange(view, parseDateOnly(shownKey)),
    [view, shownKey]
  );
  const days = useMemo(() => daysOf(range), [range]);

  const eventsKey = useTicker(settings.refreshMinutes);
  const calendarsKey = useTicker(60);
  const isEnabled = useCallback(
    (calendar: CalendarInfo) =>
      settings.calendars[calendar.id] ??
      (calendar.selected && !calendar.hidden),
    [settings.calendars]
  );
  const { calendars, events, status } = useCalendarData({
    range,
    isEnabled,
    eventsKey,
    calendarsKey,
    onSignedOut: signedOut,
  });

  const go = (direction: 1 | -1) =>
    setAnchor(stepAnchor(view, shown, direction));
  const pagerRef = useSwipe(go);
  const openDay = (day: Date) => {
    setAnchor(day);
    setViewOverride('day');
  };
  const chooseView = (next: ViewName) => {
    setViewOverride(null);
    update({ view: next });
  };

  const showingToday = anchor === null || dayKey(anchor) === dayKey(now);
  const stale = status.failed.length > 0;

  return (
    <div className={classes.shell}>
      <header className={classes.header}>
        <div className={classes.headerMain}>
          <h1 className={classes.title}>{viewTitle(view, range, shown)}</h1>
          <div
            className={`${classes.controls} ${veiled ? classes.hidden : ''}`}
          >
            <button
              type="button"
              className={classes.iconButton}
              onClick={() => go(-1)}
              aria-label="Previous"
            >
              <FiChevronLeft />
            </button>
            <button
              type="button"
              className={`${classes.button} ${showingToday ? classes.chosen : ''}`}
              onClick={() => {
                setAnchor(null);
                setViewOverride(null);
                setResetKey((key) => key + 1);
              }}
            >
              Today
            </button>
            <button
              type="button"
              className={classes.iconButton}
              onClick={() => go(1)}
              aria-label="Next"
            >
              <FiChevronRight />
            </button>
            <div className={classes.viewSwitch}>
              {VIEWS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  className={`${classes.viewButton} ${option.value === view ? classes.chosen : ''}`}
                  onClick={() => chooseView(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={classes.headerSide}>
          {stale && (
            <span
              className={classes.staleBadge}
              title={`Couldn't refresh ${status.failed.join(', ')}`}
            >
              {status.lastUpdated
                ? `Updated ${formatTime(status.lastUpdated, settings.clock24h)}`
                : 'Offline'}
            </span>
          )}
          <span className={classes.clock}>
            <span className={classes.clockTime}>
              {settings.clock24h ? format(now, 'HH:mm') : format(now, 'h:mm')}
            </span>
            {!settings.clock24h && (
              <span className={classes.clockSuffix}>{format(now, 'a')}</span>
            )}
          </span>
          <div
            className={`${classes.controls} ${veiled ? classes.hidden : ''}`}
          >
            {fullscreen.supported && (
              <button
                type="button"
                className={classes.iconButton}
                onClick={fullscreen.toggle}
                aria-label={
                  fullscreen.active ? 'Exit full screen' : 'Full screen'
                }
              >
                {fullscreen.active ? <FiMinimize /> : <FiMaximize />}
              </button>
            )}
            <button
              type="button"
              className={classes.iconButton}
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
            >
              <FiSettings />
            </button>
          </div>
        </div>
      </header>

      <main className={classes.main}>
        {status.loading && events.length === 0 && (
          <div className={classes.loadingBar} />
        )}
        <div ref={pagerRef} className={classes.pager}>
          {view === 'month' || view === 'twoWeeks' ? (
            <MonthGrid
              days={days}
              month={view === 'month' ? shown : undefined}
              events={events}
              now={now}
              settings={settings}
              onSelect={setSelected}
              onDay={openDay}
            />
          ) : (
            <TimeGrid
              days={days}
              events={events}
              now={now}
              settings={settings}
              onSelect={setSelected}
              onDay={openDay}
              resetKey={resetKey}
            />
          )}
        </div>
      </main>

      {/* While the buttons are hidden, the first tap only brings them back. */}
      {veiled && (
        <div
          className={classes.veil}
          onClick={() => setVeiled(false)}
          aria-hidden
        />
      )}
      {selected && (
        <EventPopup
          event={selected}
          clock24h={settings.clock24h}
          onClose={() => setSelected(null)}
        />
      )}
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          update={update}
          calendars={calendars ?? []}
          isEnabled={isEnabled}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
