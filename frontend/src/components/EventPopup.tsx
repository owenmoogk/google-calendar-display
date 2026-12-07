import { addDays, format, isSameDay } from 'date-fns';

import { formatTime } from '@calendar/dates';
import type { DisplayEvent } from '@calendar/events';
import { descriptionText } from '@calendar/events';

import classes from './Display.module.css';

function whenText(event: DisplayEvent, clock24h: boolean) {
  if (event.allDay) {
    const last = addDays(event.end, -1);
    return isSameDay(event.start, last)
      ? format(event.start, 'EEEE, MMMM d')
      : `${format(event.start, 'EEE, MMM d')} – ${format(last, 'EEE, MMM d')}`;
  }
  const time = (date: Date) => formatTime(date, clock24h);
  if (isSameDay(event.start, event.end)) {
    return `${format(event.start, 'EEEE, MMMM d')} · ${time(event.start)} – ${time(event.end)}`;
  }
  return `${format(event.start, 'EEE, MMM d')}, ${time(event.start)} – ${format(event.end, 'EEE, MMM d')}, ${time(event.end)}`;
}

export function EventPopup(props: {
  event: DisplayEvent;
  clock24h: boolean;
  onClose: () => void;
}) {
  const { event, clock24h, onClose } = props;
  const description = event.description
    ? descriptionText(event.description)
    : '';

  return (
    <div className={classes.overlay} onClick={onClose}>
      <div
        className={classes.popup}
        onClick={(clickEvent) => clickEvent.stopPropagation()}
        role="dialog"
        aria-label={event.title}
      >
        <button
          type="button"
          className={classes.closeButton}
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
        <div className={classes.popupHead}>
          <span
            className={classes.swatch}
            style={{ backgroundColor: event.color }}
          />
          <div>
            <div className={classes.popupTitle}>{event.title}</div>
            <div className={classes.popupWhen}>{whenText(event, clock24h)}</div>
          </div>
        </div>
        {event.location && (
          <div className={classes.popupRow}>
            <span className={classes.popupLabel}>Where</span>
            {event.location}
          </div>
        )}
        <div className={classes.popupRow}>
          <span className={classes.popupLabel}>Calendar</span>
          {event.calendarName}
        </div>
        {description && (
          <div className={classes.popupDescription} data-scroll>
            {description}
          </div>
        )}
      </div>
    </div>
  );
}
