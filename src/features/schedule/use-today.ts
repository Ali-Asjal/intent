'use client';

import { useSyncExternalStore } from 'react';
import { toLocalDate, type LocalDate } from '@/domain/schedule/calendar';

// Re-read when the tab is shown again, so a tab left open overnight catches up.
function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** The visitor's local date. `null` on the server, which doesn't know their time zone. */
export function useToday(): LocalDate | null {
  return useSyncExternalStore(
    subscribe,
    () => toLocalDate(new Date()),
    () => null,
  );
}
