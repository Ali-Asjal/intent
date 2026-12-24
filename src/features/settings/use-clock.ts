'use client';

import { useMemo } from 'react';
import { useStoredChoice } from '@/components/layout/browser-state';
import { clocks, formatHour, formatMinute, formatSpan } from '@/domain/schedule/blocks';

export function useClock() {
  return useStoredChoice('intent:clock', clocks, '24');
}

/** Writes times by the chosen clock. */
export function useTimeFormat() {
  const [clock] = useClock();
  return useMemo(
    () => ({
      clock,
      formatTime: (minute: number) => formatMinute(minute, clock),
      /** A time with nothing but hours, for the side of the calendar. */
      formatHour: (hour: number) => formatHour(hour, clock),
      timeRange: (startMinute: number | null, durationMin: number | null) =>
        startMinute === null || durationMin === null
          ? 'All day'
          : formatSpan(startMinute, startMinute + durationMin, clock),
    }),
    [clock],
  );
}
