import { useCallback, useEffect, useState } from 'react';

/** The current time, updated at the turn of every minute. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      const current = new Date();
      setNow(current);
      // Wake just after the next minute starts (timers drift on old iPads).
      timer = window.setTimeout(tick, 60_500 - (current.getTime() % 60_000));
    };
    timer = window.setTimeout(tick, 60_500 - (Date.now() % 60_000));
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

/** A number that goes up every `minutes`, and whenever the page is shown again. */
export function useTicker(minutes: number) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((current) => current + 1);
    const timer = window.setInterval(bump, minutes * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', bump);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', bump);
    };
  }, [minutes]);
  return tick;
}

/** True after `ms` without a touch, click or key; `wake` resets it. */
export function useIdle(ms: number) {
  const [idle, setIdle] = useState(false);
  const [activity, setActivity] = useState(0);

  const wake = useCallback(() => {
    setIdle(false);
    setActivity((current) => current + 1);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setIdle(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms, activity]);

  useEffect(() => {
    const events = ['touchstart', 'mousedown', 'keydown'];
    for (const name of events) window.addEventListener(name, wake, true);
    return () => {
      for (const name of events) window.removeEventListener(name, wake, true);
    };
  }, [wake]);

  return idle;
}

/**
 * Wall-display behaviour for the whole page:
 * - the app's height follows window.innerHeight (iOS's 100vh includes the
 *   hidden toolbars),
 * - no rubber-band scrolling except inside [data-scroll] elements (iOS 12
 *   has no overscroll-behavior),
 * - no pinch zoom (iOS 10+ ignores user-scalable=no).
 */
export function useKioskPage() {
  useEffect(() => {
    const setHeight = () => {
      document.documentElement.style.setProperty(
        '--app-height',
        `${String(window.innerHeight)}px`
      );
    };
    setHeight();
    // iOS reports the new size a moment after orientationchange.
    const onRotate = () => window.setTimeout(setHeight, 300);
    window.addEventListener('resize', setHeight);
    window.addEventListener('orientationchange', onRotate);

    const onTouchMove = (event: TouchEvent) => {
      const target = event.target as Element | null;
      if (event.touches.length > 1 || !target?.closest('[data-scroll]')) {
        event.preventDefault();
      }
    };
    const onGesture = (event: Event) => event.preventDefault();
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('gesturestart', onGesture);

    document.documentElement.classList.add('kiosk');
    return () => {
      window.removeEventListener('resize', setHeight);
      window.removeEventListener('orientationchange', onRotate);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('gesturestart', onGesture);
      document.documentElement.classList.remove('kiosk');
    };
  }, []);
}

/** Opened from the home screen as a web app (no Safari bars). */
export function isStandalone() {
  return (
    window.navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

/** lib.dom says these always exist; old Safari only has the prefixed ones. */
type FullscreenApis = {
  root: {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => void;
  };
  doc: {
    fullscreenElement?: Element | null;
    webkitFullscreenElement?: Element | null;
    exitFullscreen?: () => Promise<void>;
    webkitExitFullscreen?: () => void;
  };
};

const fullscreenApis = () =>
  ({
    root: document.documentElement,
    doc: document,
  }) as FullscreenApis;

function inFullscreen() {
  const { doc } = fullscreenApis();
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** Element full screen, where the browser has it (iPad Safari 12+ prefixed). */
export function useFullscreen() {
  const [active, setActive] = useState(inFullscreen);

  useEffect(() => {
    const onChange = () => setActive(inFullscreen());
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const toggle = useCallback(() => {
    const { root, doc } = fullscreenApis();
    if (inFullscreen()) {
      if (doc.exitFullscreen) void document.exitFullscreen();
      else document.webkitExitFullscreen?.();
    } else if (root.requestFullscreen) {
      void document.documentElement.requestFullscreen();
    } else {
      document.documentElement.webkitRequestFullscreen?.();
    }
  }, []);

  const { root } = fullscreenApis();
  const supported =
    !isStandalone() &&
    Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen);

  return { supported, active, toggle };
}

const RELOAD_HOUR = 3;

/**
 * Reloads the page once a night, to pick up new releases and start fresh
 * (old Safari slowly leaks memory). Only if the site answers, so a reload
 * while offline can't leave Safari's error page on the wall.
 */
export function useNightlyReload(now: Date) {
  const [loadedAt] = useState(() => Date.now());
  useEffect(() => {
    if (now.getHours() !== RELOAD_HOUR) return;
    if (Date.now() - loadedAt < 2 * 60 * 60 * 1000) return;
    let cancelled = false;
    fetch(window.location.href, { cache: 'no-store' }).then(
      (res) => {
        if (!cancelled && res.ok) window.location.reload();
      },
      () => undefined
    );
    return () => {
      cancelled = true;
    };
  }, [now, loadedAt]);
}
