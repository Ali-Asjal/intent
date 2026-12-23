import { dayMinutes, type Timed } from './layout';

/** Blocks placed on the grid start and end on a quarter hour. */
export const step = 15;
export const defaultLength = 60;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
export const snap = (minute: number) => Math.round(minute / step) * step;

/** A block of this length starting near `startMinute`, kept inside the day. */
export function placeAt(startMinute: number, durationMin: number): Timed {
  const length = clamp(durationMin, step, dayMinutes);
  return { startMinute: clamp(snap(startMinute), 0, dayMinutes - length), durationMin: length };
}

/** The same block with its end dragged to `endMinute`. */
export function resizeTo(startMinute: number, endMinute: number): Timed {
  const end = clamp(snap(endMinute), Math.min(startMinute + step, dayMinutes), dayMinutes);
  return { startMinute, durationMin: end - startMinute };
}

/** The range covered by dragging from one point of the day to another. */
export function selectionBetween(anchor: number, current: number): Timed {
  const floor = (minute: number) => Math.floor(minute / step) * step;
  const first = clamp(floor(Math.min(anchor, current)), 0, dayMinutes - step);
  const last = clamp(Math.ceil(Math.max(anchor, current) / step) * step, first + step, dayMinutes);
  return { startMinute: first, durationMin: last - first };
}
