import { toLocalDate, type LocalDate } from '../schedule/calendar';
import type { Segment } from './session';

/** A shorter break than this is drawn as part of one stretch, to keep the calendar readable. */
export const joinedPause = 5 * 60_000;

export type RecordedSpan = { date: LocalDate; startMinute: number; durationMin: number };

const minuteOf = (time: Date) => time.getHours() * 60 + time.getMinutes();

/**
 * Where a session appears on the calendar, in the visitor's local time: one span for each stretch
 * of work, cut at midnight. A running segment reaches `now`.
 */
export function recordedSpans(segments: readonly Segment[], now: number): RecordedSpan[] {
  const stretches: { from: number; to: number }[] = [];
  for (const { startedAt, endedAt } of segments) {
    const to = Math.max(endedAt ?? now, startedAt);
    const last = stretches.at(-1);
    if (last && startedAt - last.to < joinedPause) last.to = to;
    else stretches.push({ from: startedAt, to });
  }

  return stretches.flatMap(({ from, to }) => {
    const spans: RecordedSpan[] = [];
    let start = new Date(from);
    for (;;) {
      const midnight = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      const end = Math.min(to, midnight.getTime());
      const startMinute = minuteOf(start);
      const endMinute = end === midnight.getTime() ? 24 * 60 : minuteOf(new Date(end));
      spans.push({
        date: toLocalDate(start),
        startMinute,
        // Even a few seconds of work leaves a mark.
        durationMin: Math.max(1, endMinute - startMinute),
      });
      if (to <= midnight.getTime()) return spans;
      start = midnight;
    }
  });
}
