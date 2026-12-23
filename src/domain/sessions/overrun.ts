import type { Segment } from './session';
import { activeMs } from './time';

const minute = 60_000;

/** How far past its plan a session runs before it may have been forgotten. */
const pastPlan = 30 * minute;
/** The same for a session without a plan, as time worked. */
const longWithoutPlan = 4 * 60 * minute;

/** Whether to ask if a session is still going. Only a running one can gather time by mistake. */
export function needsCheck(
  segments: readonly Segment[],
  plannedMinutes: number | null,
  now: number,
): boolean {
  if (segments.at(-1)?.endedAt !== null) return false;
  const limit = plannedMinutes === null ? longWithoutPlan : plannedMinutes * minute + pastPlan;
  return activeMs(segments, now) >= limit;
}

/** When a running session reached its planned length, if that was since it last began. */
export function plannedEnd(
  segments: readonly Segment[],
  plannedMinutes: number | null,
): number | null {
  const open = segments.at(-1);
  if (plannedMinutes === null || !open || open.endedAt !== null) return null;
  const left = plannedMinutes * minute - activeMs(segments.slice(0, -1), 0);
  return left > 0 ? open.startedAt + left : null;
}
