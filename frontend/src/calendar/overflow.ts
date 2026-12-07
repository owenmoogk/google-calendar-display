import type { Bar } from './layout';

/**
 * When more lanes are packed than fit, the last visible lane becomes
 * "+N more" for each column that has hidden bars.
 */
export function fitLanes(
  bars: Bar[],
  laneCount: number,
  maxLanes: number,
  columns: number
) {
  if (laneCount <= maxLanes) {
    return { visible: bars, lanes: laneCount, more: [] as number[] };
  }
  const keep = Math.max(0, maxLanes - 1);
  const more = Array.from({ length: columns }, () => 0);
  for (const bar of bars) {
    if (bar.lane < keep) continue;
    for (let col = bar.startCol; col < bar.endCol; col++) more[col] += 1;
  }
  return {
    visible: bars.filter((bar) => bar.lane < keep),
    lanes: maxLanes,
    more,
  };
}
