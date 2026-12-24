import type { Segment } from './session';

/**
 * Time worked between `from` and `to`, leaving out pauses. A running segment counts up to `now`.
 */
export function activeMsBetween(
  segments: readonly Segment[],
  from: number,
  to: number,
  now: number,
): number {
  return segments.reduce((total, { startedAt, endedAt }) => {
    const overlap = Math.min(endedAt ?? now, to) - Math.max(startedAt, from);
    return total + Math.max(0, overlap);
  }, 0);
}

export const activeMs = (segments: readonly Segment[], now: number) =>
  activeMsBetween(segments, -Infinity, Infinity, now);

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** A running timer, such as `04:09` or `1:04:09`. */
export function formatTimer(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(seconds / 3600);
  const clock = `${twoDigits(Math.floor(seconds / 60) % 60)}:${twoDigits(seconds % 60)}`;
  return hours > 0 ? `${String(hours)}:${clock}` : clock;
}

/** A total, in whole minutes, such as `45m` or `2h 5m`. Some time, but under a minute, is `<1m`. */
export function formatDuration(ms: number): string {
  if (ms > 0 && ms < 60_000) return '<1m';
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  const hours = Math.floor(minutes / 60);
  if (hours === 0) return `${String(minutes)}m`;
  return minutes % 60 === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(minutes % 60)}m`;
}
