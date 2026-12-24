/** How long a session is meant to last, in minutes. `0` means until it is finished. */

export const minLength = 5;
/** One turn of the dial. */
export const maxLength = 480;

/** `0`, or a whole number the dial can show. */
export const clampLength = (minutes: number) =>
  minutes > 0 ? Math.min(Math.max(Math.round(minutes), minLength), maxLength) : 0;

/** A length as the browser kept it. Anything unreadable is no set length. */
export function readLength(stored: string): number {
  const minutes = Number(stored);
  return Number.isFinite(minutes) ? clampLength(minutes) : 0;
}

/** One step of `by` minutes. Going below the shortest length leaves none set. */
export function stepLength(value: number, by: number): number {
  const next = value + by;
  return by < 0 && next < minLength ? 0 : clampLength(next);
}

/**
 * The length a pointer on the dial means, in steps of five, with the top meaning none. `x` and
 * `y` are measured from its centre, with `y` downwards. While dragging, `previous` is the length
 * so far, so that crossing the top stops at that end rather than jumping to the other.
 */
export function dialLength(previous: number | null, x: number, y: number): number {
  const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  const minutes = (Math.round((turn * maxLength) / 5) * 5) % maxLength;
  const quarter = maxLength / 4;
  if (previous !== null && previous > 3 * quarter && minutes < quarter) return maxLength;
  if (previous !== null && previous < quarter && minutes > 3 * quarter) return 0;
  return minutes;
}
