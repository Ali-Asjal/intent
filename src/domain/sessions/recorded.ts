import type { LocalDate } from '../schedule/calendar';
import { dayMinutes } from '../schedule/layout';
import type { Segment } from './session';
import { clockAt, nextDayStart } from './time-zone';

/** A shorter break than this is drawn as part of one stretch, to keep the calendar readable. */
export const joinedPause = 5 * 60_000;

export type RecordedSpan = { date: LocalDate; startMinute: number; durationMin: number };

/**
 * Where a session appears on the calendar: one span for each stretch of work, cut at midnight. A
 * running segment reaches `now`. Times are those of `timeZone`, where the work was done, so it
 * stays beside its plan when seen from elsewhere. Without one they are the visitor's own.
 */
export function recordedSpans(
  segments: readonly Segment[],
  now: number,
  timeZone?: string,
): RecordedSpan[] {
  const stretches: { from: number; to: number }[] = [];
  for (const { startedAt, endedAt } of segments) {
    const to = Math.max(endedAt ?? now, startedAt);
    const last = stretches.at(-1);
    if (last && startedAt - last.to < joinedPause) last.to = to;
    else stretches.push({ from: startedAt, to });
  }

  return stretches.flatMap(({ from, to }) => {
    const spans: RecordedSpan[] = [];
    let start = from;
    for (;;) {
      const { date, minute } = clockAt(start, timeZone);
      const sameDay = clockAt(to, timeZone).date === date;
      const midnight = sameDay ? Infinity : nextDayStart(start, timeZone);
      const end = Math.min(to, midnight);
      // Real time passed, not the difference on the clock, which can change in between.
      const passed = Math.floor((end - (start - (start % 60_000))) / 60_000);
      spans.push({
        date,
        startMinute: minute,
        // Even a few seconds of work leaves a mark.
        durationMin: Math.min(Math.max(1, passed), dayMinutes - minute),
      });
      if (to <= midnight) return spans;
      start = midnight;
    }
  });
}

/** Each day the session has work on, the first one first. */
export const daysWorked = (
  segments: readonly Segment[],
  now: number,
  timeZone?: string,
): LocalDate[] => [...new Set(recordedSpans(segments, now, timeZone).map((span) => span.date))];
