import type { CalendarInfo } from '@gcal/shared';
import type { ReactNode } from 'react';

import { formatHour } from '@calendar/dates';
import { appUrl } from '@global/config';
import { useSession } from '@global/session';
import type { Settings } from '@global/settings';
import { VIEWS } from '@global/settings';

import classes from './Display.module.css';

function Section(props: { title: string; children: ReactNode }) {
  return (
    <div className={classes.section}>
      <div className={classes.sectionTitle}>{props.title}</div>
      {props.children}
    </div>
  );
}

/** A row of buttons, one pressed. */
function Choice<T extends string | number | boolean>(props: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className={classes.choices}>
      {props.options.map((option) => (
        <button
          type="button"
          key={String(option.value)}
          className={`${classes.choice} ${option.value === props.value ? classes.chosen : ''}`}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const HOURS = Array.from({ length: 25 }, (_, hour) => hour);

export function SettingsPanel(props: {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  calendars: CalendarInfo[];
  isEnabled: (calendar: CalendarInfo) => boolean;
  onClose: () => void;
}) {
  const { settings, update, calendars, isEnabled, onClose } = props;
  const { me, logout } = useSession();

  const setAll = (on: boolean) =>
    update({
      calendars: Object.fromEntries(
        calendars.map((calendar) => [calendar.id, on])
      ),
    });

  return (
    <div className={classes.overlay} onClick={onClose}>
      <div
        className={classes.panel}
        onClick={(event) => event.stopPropagation()}
        data-scroll
      >
        <div className={classes.panelHead}>
          <span className={classes.panelTitle}>Settings</span>
          <button
            type="button"
            className={classes.closeButton}
            onClick={onClose}
            aria-label="Close settings"
          >
            ×
          </button>
        </div>

        <Section title="View">
          <Choice
            value={settings.view}
            options={VIEWS}
            onChange={(view) => update({ view })}
          />
        </Section>

        <Section title="Calendars">
          <div className={classes.choices}>
            <button
              type="button"
              className={classes.choice}
              onClick={() => setAll(true)}
            >
              All
            </button>
            <button
              type="button"
              className={classes.choice}
              onClick={() => setAll(false)}
            >
              None
            </button>
          </div>
          {calendars.map((calendar) => {
            const on = isEnabled(calendar);
            return (
              <label key={calendar.id} className={classes.calendarRow}>
                <input
                  type="checkbox"
                  className={classes.hiddenInput}
                  checked={on}
                  onChange={() =>
                    update({
                      calendars: { ...settings.calendars, [calendar.id]: !on },
                    })
                  }
                />
                <span
                  className={classes.checkbox}
                  style={{
                    backgroundColor: on ? calendar.backgroundColor : undefined,
                    borderColor: calendar.backgroundColor,
                  }}
                >
                  {on ? '✓' : ''}
                </span>
                <span className={classes.calendarName}>{calendar.name}</span>
              </label>
            );
          })}
        </Section>

        <Section title="Hours shown in day and week views">
          <div className={classes.inline}>
            <select
              className={classes.select}
              value={settings.startHour}
              onChange={(event) => {
                const startHour = Number(event.target.value);
                update({
                  startHour,
                  endHour: Math.max(settings.endHour, startHour + 1),
                });
              }}
            >
              {HOURS.slice(0, 24).map((hour) => (
                <option key={hour} value={hour}>
                  {formatHour(hour, settings.clock24h)}
                </option>
              ))}
            </select>
            <span className={classes.inlineText}>to</span>
            <select
              className={classes.select}
              value={settings.endHour}
              onChange={(event) => {
                const endHour = Number(event.target.value);
                update({
                  endHour,
                  startHour: Math.min(settings.startHour, endHour - 1),
                });
              }}
            >
              {HOURS.slice(1).map((hour) => (
                <option key={hour} value={hour}>
                  {hour === 24
                    ? 'Midnight'
                    : formatHour(hour, settings.clock24h)}
                </option>
              ))}
            </select>
          </div>
        </Section>

        <Section title="Text size">
          <Choice
            value={settings.textSize}
            options={[
              { value: 'small', label: 'Small' },
              { value: 'medium', label: 'Medium' },
              { value: 'large', label: 'Large' },
            ]}
            onChange={(textSize) => update({ textSize })}
          />
        </Section>

        <Section title="Theme">
          <Choice
            value={settings.theme}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            onChange={(theme) => update({ theme })}
          />
        </Section>

        <Section title="Clock">
          <Choice
            value={settings.clock24h}
            options={[
              { value: false, label: '12-hour' },
              { value: true, label: '24-hour' },
            ]}
            onChange={(clock24h) => update({ clock24h })}
          />
        </Section>

        <Section title="Check for changes every">
          <Choice
            value={settings.refreshMinutes}
            options={[1, 5, 15, 30].map((minutes) => ({
              value: minutes,
              label: `${String(minutes)} min`,
            }))}
            onChange={(refreshMinutes) => update({ refreshMinutes })}
          />
        </Section>

        <Section title="Buttons">
          <Choice
            value={settings.autoHide}
            options={[
              { value: true, label: 'Hide when idle' },
              { value: false, label: 'Always show' },
            ]}
            onChange={(autoHide) => update({ autoHide })}
          />
        </Section>

        <Section title="Account">
          <p className={classes.hint}>
            Signed in as <b>{me?.email}</b>. These settings are saved on this
            device only.
          </p>
          <p className={classes.hint}>
            To set up another display, open <b>{appUrl()}</b> on it and enter
            its code at <b>{appUrl('link')}</b>.
          </p>
          <button
            type="button"
            className={classes.choice}
            onClick={() => void logout()}
          >
            Sign out this display
          </button>
        </Section>
      </div>
    </div>
  );
}
