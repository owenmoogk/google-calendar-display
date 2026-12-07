import { useEffect, useRef } from 'react';

/** Movement before a touch counts as a horizontal or vertical drag. */
const LOCK = 10;
/** A swipe pages once it has moved this share of the width... */
const PAGE_SHARE = 0.2;
/** ...or is flicked faster than this, in px per ms. */
const FLICK = 0.4;
/** A flick still has to travel this far (px). */
const FLICK_MIN = 50;
const SLIDE_MS = 180;

/**
 * Swipe left or right to page, like the iOS Calendar: the element follows the
 * finger, then slides out and the next page slides in. Vertical drags are left
 * to scrolling, and two fingers (a pinch) cancel the swipe.
 */
export function useSwipe(onSwipe: (direction: 1 | -1) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onSwipe);
  latest.current = onSwipe;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let drag: { x: number; y: number; time: number; dx: number } | null = null;
    let mode: 'none' | 'horizontal' | 'vertical' = 'none';
    let timer = 0;

    const move = (x: number, animate: boolean) => {
      element.style.transition = animate
        ? `transform ${String(SLIDE_MS)}ms ease-out`
        : 'none';
      element.style.transform = x ? `translate3d(${String(x)}px, 0, 0)` : '';
    };
    const settle = () => {
      if (mode === 'horizontal') move(0, true);
      drag = null;
      mode = 'none';
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || timer) {
        settle();
        return;
      }
      const touch = event.touches[0];
      drag = { x: touch.clientX, y: touch.clientY, time: Date.now(), dx: 0 };
      mode = 'none';
    };
    const onMove = (event: TouchEvent) => {
      if (!drag) return;
      if (event.touches.length !== 1) {
        settle();
        return;
      }
      const touch = event.touches[0];
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (mode === 'none') {
        if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
        mode = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      }
      if (mode !== 'horizontal') return;
      event.preventDefault();
      drag.dx = dx;
      move(dx, false);
    };
    const onEnd = () => {
      if (!drag || mode !== 'horizontal') {
        drag = null;
        mode = 'none';
        return;
      }
      const { dx } = drag;
      const speed = Math.abs(dx) / Math.max(1, Date.now() - drag.time);
      const width = element.offsetWidth;
      drag = null;
      mode = 'none';
      const flick = speed >= FLICK && Math.abs(dx) >= FLICK_MIN;
      if (Math.abs(dx) < width * PAGE_SHARE && !flick) {
        move(0, true);
        return;
      }
      const direction = dx < 0 ? 1 : -1;
      move(-direction * width, true);
      timer = window.setTimeout(() => {
        latest.current(direction);
        // The next page comes in from the side the finger came from.
        move(direction * width, false);
        // Reading the layout applies that jump before the slide starts.
        void element.offsetWidth;
        move(0, true);
        timer = window.setTimeout(() => {
          timer = 0;
        }, SLIDE_MS);
      }, SLIDE_MS);
    };

    element.addEventListener('touchstart', onStart, { passive: true });
    // Not passive: a horizontal drag stops the page from scrolling.
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', settle);
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', settle);
    };
  }, []);

  return ref;
}
