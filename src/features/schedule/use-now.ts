'use client';

import { useSyncExternalStore } from 'react';

const minute = 60_000;

// Also re-read when the tab is shown again, because browsers slow timers in hidden tabs.
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 15_000);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/**
 * The visitor's local time, to the minute. `null` on the server, which doesn't know their time
 * zone.
 */
export function useNow(): Date | null {
  const time = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / minute) * minute,
    () => null,
  );
  return time === null ? null : new Date(time);
}
