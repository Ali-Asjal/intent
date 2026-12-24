'use client';

import { useCallback, useSyncExternalStore } from 'react';

const step = 250;
const read = () => Math.floor(Date.now() / step) * step;

/** The time, updated several times a second while `running`, for timers. */
export function useTicker(running: boolean) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!running) return () => undefined;
      const timer = setInterval(onChange, step);
      // Browsers slow timers in hidden tabs, so catch up as soon as the tab is shown.
      document.addEventListener('visibilitychange', onChange);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onChange);
      };
    },
    [running],
  );
  return useSyncExternalStore(subscribe, read, () => 0);
}
