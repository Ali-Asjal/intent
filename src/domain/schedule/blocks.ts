import { addDays, type LocalDate } from './calendar';

export const blockKinds = ['EVENT', 'TASK', 'DEEP_WORK'] as const;
export type BlockKind = (typeof blockKinds)[number];

/** Colours a block can be given by hand. They include every goal colour. */
export const blockColors = [
  'rose',
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'sky',
  'indigo',
  'violet',
  'slate',
] as const;
export type BlockColor = (typeof blockColors)[number];

export const repeats = ['none', 'daily', 'weekdays', 'weekly'] as const;
export type Repeat = (typeof repeats)[number];

/** 1 = Monday, 7 = Sunday. */
export function weekdayOf(date: LocalDate): number {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/** The weekdays a repeating block falls on, given the day it was first planned for. */
export function weekdaysFor(repeat: Exclude<Repeat, 'none'>, date: LocalDate): number[] {
  if (repeat === 'daily') return [1, 2, 3, 4, 5, 6, 7];
  if (repeat === 'weekdays') return [1, 2, 3, 4, 5];
  return [weekdayOf(date)];
}

/** Every day from `from` to `to` (inclusive) on which the series happens. */
export function datesInRange(
  series: { weekdays: readonly number[]; startsOn: LocalDate; endsOn: LocalDate | null },
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  // `YYYY-MM-DD` strings sort in date order.
  const first = series.startsOn > from ? series.startsOn : from;
  const last = series.endsOn !== null && series.endsOn < to ? series.endsOn : to;
  const dates: LocalDate[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    if (series.weekdays.includes(weekdayOf(date))) dates.push(date);
  }
  return dates;
}

/** All-day blocks first, then by start time. */
export function byStartTime(
  a: { startMinute: number | null; title: string },
  b: { startMinute: number | null; title: string },
): number {
  return (a.startMinute ?? -1) - (b.startMinute ?? -1) || a.title.localeCompare(b.title);
}

export function formatMinute(minute: number): string {
  const wrapped = minute % (24 * 60);
  const hours = String(Math.floor(wrapped / 60)).padStart(2, '0');
  return `${hours}:${String(wrapped % 60).padStart(2, '0')}`;
}

export function parseTime(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
