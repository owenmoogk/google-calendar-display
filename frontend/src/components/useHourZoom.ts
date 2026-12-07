import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

const DAY_HOURS = 24;
/** Zoomed all the way in, this many hours fill the screen. */
const MIN_SPAN = 2;
/** Fingers closer than this (px, vertically) count as this far apart. */
const MIN_DISTANCE = 60;

const clampSpan = (span: number) =>
  Math.min(DAY_HOURS, Math.max(MIN_SPAN, span));
const quarter = (hours: number) => Math.round(hours * 4) / 4;

/**
 * A scrolling, pinch-to-zoom day of 24 hours, like the iOS Calendar. It opens
 * showing `span` hours from `start`, and goes back there when `resetKey`
 * changes.
 *
 * The canvas height is set directly while pinching, so a pinch doesn't
 * re-render the grid every frame; everything inside it is placed in % of the
 * day. React hears about the new size when the fingers lift.
 */
export function useHourZoom(options: {
  start: number;
  span: number;
  resetKey: number;
}) {
  const { start, span, resetKey } = options;
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  /** Hours on screen right now, mid-pinch included. */
  const spanRef = useRef(clampSpan(span));
  /** The viewport height the canvas was last sized for. */
  const heightRef = useRef(0);
  const [scale, setScale] = useState({ hourPx: 40, emPx: 16 });
  const [visible, setVisible] = useState({ top: start, bottom: start + span });

  const hourPx = () =>
    (viewportRef.current?.clientHeight ?? 0) / spanRef.current;

  /** Shows `nextSpan` hours with `topHour` at the top edge. */
  const apply = useCallback((nextSpan: number, topHour: number) => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas) return;
    spanRef.current = clampSpan(nextSpan);
    heightRef.current = viewport.clientHeight;
    const px = viewport.clientHeight / spanRef.current;
    canvas.style.height = `${String(px * DAY_HOURS)}px`;
    viewport.scrollTop = topHour * px;
  }, []);

  const readVisible = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport?.clientHeight) return;
    const px = viewport.clientHeight / spanRef.current;
    const top = quarter(viewport.scrollTop / px);
    const bottom = quarter((viewport.scrollTop + viewport.clientHeight) / px);
    setVisible((current) =>
      current.top === top && current.bottom === bottom
        ? current
        : { top, bottom }
    );
  }, []);

  const commit = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const emPx = parseFloat(window.getComputedStyle(viewport).fontSize) || 16;
    const px = viewport.clientHeight / spanRef.current;
    setScale((current) =>
      current.hourPx === px && current.emPx === emPx
        ? current
        : { hourPx: px, emPx }
    );
    readVisible();
  }, [readVisible]);

  const scrollToHour = useCallback(
    (topHour: number) => {
      apply(spanRef.current, topHour);
      commit();
    },
    [apply, commit]
  );

  /**
   * Resizes the canvas when the viewport's height changed (rotation, or the
   * all-day row growing), keeping the same hour at the top.
   */
  const remeasure = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || viewport.clientHeight === heightRef.current) return;
    const topHour = heightRef.current
      ? viewport.scrollTop / (heightRef.current / spanRef.current)
      : start;
    apply(spanRef.current, topHour);
    commit();
  }, [apply, commit, start]);

  // Open (and reset) on the configured hours.
  useLayoutEffect(() => {
    apply(span, start);
    commit();
  }, [apply, commit, start, span, resetKey]);

  // iOS 12 has no ResizeObserver, so check after every render too.
  useLayoutEffect(remeasure);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const later = () => window.setTimeout(remeasure, 300);

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        readVisible();
      });
    };

    let pinch: { distance: number; span: number; anchor: number } | null = null;
    const fingers = (event: TouchEvent) => {
      const [a, b] = [event.touches[0], event.touches[1]];
      const top = viewport.getBoundingClientRect().top;
      return {
        // Like the iOS Calendar, only the vertical spread zooms.
        distance: Math.max(Math.abs(a.clientY - b.clientY), MIN_DISTANCE),
        middle: (a.clientY + b.clientY) / 2 - top,
      };
    };
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const { distance, middle } = fingers(event);
      // The hour between the fingers stays between them.
      pinch = {
        distance,
        span: spanRef.current,
        anchor: (viewport.scrollTop + middle) / hourPx(),
      };
    };
    const onMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length < 2) return;
      event.preventDefault();
      const { distance, middle } = fingers(event);
      const next = clampSpan((pinch.span * pinch.distance) / distance);
      apply(next, pinch.anchor - middle / (viewport.clientHeight / next));
    };
    const onEnd = (event: TouchEvent) => {
      if (!pinch || event.touches.length >= 2) return;
      pinch = null;
      commit();
    };
    // Trackpad pinch (ctrl + wheel) for a desktop browser.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const middle = event.clientY - viewport.getBoundingClientRect().top;
      const anchor = (viewport.scrollTop + middle) / hourPx();
      const next = clampSpan(spanRef.current * Math.exp(event.deltaY * 0.01));
      apply(next, anchor - middle / (viewport.clientHeight / next));
      commit();
    };

    window.addEventListener('resize', remeasure);
    window.addEventListener('orientationchange', later);
    viewport.addEventListener('scroll', onScroll);
    viewport.addEventListener('touchstart', onStart, { passive: true });
    viewport.addEventListener('touchmove', onMove, { passive: false });
    viewport.addEventListener('touchend', onEnd);
    viewport.addEventListener('touchcancel', onEnd);
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', remeasure);
      window.removeEventListener('orientationchange', later);
      viewport.removeEventListener('scroll', onScroll);
      viewport.removeEventListener('touchstart', onStart);
      viewport.removeEventListener('touchmove', onMove);
      viewport.removeEventListener('touchend', onEnd);
      viewport.removeEventListener('touchcancel', onEnd);
      viewport.removeEventListener('wheel', onWheel);
    };
  }, [apply, commit, readVisible, remeasure]);

  return { viewportRef, canvasRef, ...scale, visible, scrollToHour };
}
