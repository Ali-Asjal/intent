/** The rules of recording. Times are milliseconds, passed in by the caller. */

import type { Segment } from '../sessions/session';

/** One frame a second, until a long session makes the frames further apart. */
export const firstIntervalMs = 1000;
/** Storage holds no more frames than this, however long the session. */
export const frameCeiling = 3600;
/** What a 1080p frame is assumed to average, for checking there is room. */
export const frameBytes = 150_000;

/** A stretch with no frames that wasn't asked for, such as sleep or an unplugged camera. */
export type Gap = { from: number; to: number };

/**
 * Chooses which camera frames to keep, by their timestamps: hidden tabs slow timers down. The
 * times kept stay on a fixed grid, so that a late frame doesn't push every later one back.
 */
export function createSampler(intervalMs: number) {
  let interval = intervalMs;
  let due: number | null = null;
  return {
    take(timestampMs: number): boolean {
      if (due !== null && timestampMs < due) return false;
      due ??= timestampMs;
      due += interval * (Math.floor((timestampMs - due) / interval) + 1);
      return true;
    },
    /**
     * For after thinning. The frame already due stays right: thinning has just removed the last
     * one, so it is one new interval after the last that survived.
     */
    setInterval(next: number) {
      interval = next;
    },
  };
}

/** The frames to remove once the ceiling is reached: every second one, keeping the first. */
export const thinned = <Key>(keys: readonly Key[]): Key[] =>
  keys.filter((_, index) => index % 2 === 1);

/**
 * The gap before a frame saved at `at`, or `null` if it came when expected. A few seconds of
 * slack covers a busy computer.
 */
export function gapBefore(lastFrameAt: number, at: number, intervalMs: number): Gap | null {
  return at - lastFrameAt > Math.max(5000, intervalMs * 2.5) ? { from: lastFrameAt, to: at } : null;
}

/** The free space to ask for, given the frames already saved. */
export const bytesNeeded = (frameCount: number) =>
  Math.max(frameCeiling - frameCount, 300) * frameBytes;

/**
 * Where an interrupted session ends if only the recorded time is kept: at its last frame, but
 * never before its last stretch of work began, or later than `now`.
 */
export function recoveryEnd(
  segments: readonly Segment[],
  lastFrameAt: number,
  now: number,
): number {
  const last = segments.at(-1);
  const earliest = last?.endedAt ?? last?.startedAt ?? now;
  return Math.min(Math.max(lastFrameAt, earliest), now);
}
