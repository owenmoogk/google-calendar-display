import { useCallback, useState } from 'react';

export type ViewName = 'day' | 'week' | 'upcoming' | 'twoWeeks' | 'month';

export const VIEWS: { value: ViewName; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'twoWeeks', label: '2 weeks' },
  { value: 'month', label: 'Month' },
];

/** This device's display settings, kept in localStorage. */
export type Settings = {
  view: ViewName;
  /** Calendars turned on or off here; others follow Google's own checkbox. */
  calendars: Record<string, boolean>;
  /** Hours shown in the day / week views. */
  startHour: number;
  endHour: number;
  refreshMinutes: number;
  theme: 'light' | 'dark';
  textSize: 'small' | 'medium' | 'large';
  clock24h: boolean;
  /** Fade the buttons out after a while without a touch. */
  autoHide: boolean;
};

const DEFAULTS: Settings = {
  view: 'week',
  calendars: {},
  startHour: 7,
  endHour: 22,
  refreshMinutes: 5,
  theme: 'light',
  textSize: 'medium',
  clock24h: false,
  autoHide: true,
};

const KEY = 'gcal-display-settings-v1';

function load(): Settings {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (!stored) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(stored) as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(load);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Private browsing on old Safari throws; settings then last until reload.
      }
      return next;
    });
  }, []);

  return [settings, update] as const;
}
