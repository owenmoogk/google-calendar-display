import type { CSSProperties } from 'react';

import type { Bar } from '@calendar/layout';

import classes from './Display.module.css';

/** Positions for a bar in a row of `columns` days, `laneHeight` em per lane. */
export function barStyle(
  bar: Bar,
  columns: number,
  laneHeight: number
): CSSProperties {
  return {
    left: `${String((bar.startCol / columns) * 100)}%`,
    width: `${String(((bar.endCol - bar.startCol) / columns) * 100)}%`,
    top: `${String(bar.lane * laneHeight)}em`,
    height: `${String(laneHeight)}em`,
  };
}

/** "+3 more" under a column with bars that don't fit. */
export function MoreLink(props: {
  count: number;
  col: number;
  columns: number;
  lane: number;
  laneHeight: number;
  onClick: () => void;
}) {
  const { count, col, columns, lane, laneHeight, onClick } = props;
  return (
    <button
      type="button"
      className={classes.more}
      style={{
        left: `${String((col / columns) * 100)}%`,
        width: `${String(100 / columns)}%`,
        top: `${String(lane * laneHeight)}em`,
        height: `${String(laneHeight)}em`,
      }}
      onClick={onClick}
    >
      +{count} more
    </button>
  );
}
