'use client';

import { useSyncExternalStore } from 'react';

const format = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

// Re-read when the tab is shown again, so a tab left open overnight catches up.
function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** The visitor's local date. Empty on the server, which doesn't know their time zone. */
export function TodayDate() {
  const today = useSyncExternalStore(
    subscribe,
    () => format.format(new Date()),
    () => '',
  );

  return <span className="text-sm font-normal text-muted-foreground">{today}</span>;
}
