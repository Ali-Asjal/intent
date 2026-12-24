import { addDays, type LocalDate } from './calendar';

export const blockKinds = ['EVENT', 'TASK', 'DEEP_WORK'] as const;
export type BlockKind = (typeof blockKinds)[number];

export const repeats = ['none', 'daily', 'weekdays', 'weekends', 'weekly'] as const;
export type Repeat = (typeof repeats)[number];

/** 1 = Monday, 7 = Sunday. */
export function weekdayOf(date: LocalDate): number {
  return ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/**
 * The weekdays a repeating block falls on, given the day it was first planned for. A weekly one
 * can have several of its own.
 */
export function weekdaysFor(
  repeat: Exclude<Repeat, 'none'>,
  date: LocalDate,
  chosen: readonly number[] = [],
): number[] {
  if (repeat === 'daily') return [1, 2, 3, 4, 5, 6, 7];
  if (repeat === 'weekdays') return [1, 2, 3, 4, 5];
  if (repeat === 'weekends') return [6, 7];
  return chosen.length > 0 ? [...new Set(chosen)].sort((a, b) => a - b) : [weekdayOf(date)];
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

export const clocks = ['24', '12'] as const;
export type Clock = (typeof clocks)[number];

const half = (minute: number) => (minute % (24 * 60) < 12 * 60 ? 'AM' : 'PM');

/** Without a clock it is the 24-hour form that `parseTime` and time fields read. */
export function formatMinute(minute: number, clock: Clock = '24'): string {
  const wrapped = minute % (24 * 60);
  const hours = Math.floor(wrapped / 60);
  const minutes = String(wrapped % 60).padStart(2, '0');
  return clock === '24'
    ? `${String(hours).padStart(2, '0')}:${minutes}`
    : `${String(hours % 12 || 12)}:${minutes} ${half(wrapped)}`;
}

/** An hour of the day, such as `09:00` or `9 AM`. */
export const formatHour = (hour: number, clock: Clock) =>
  formatMinute(hour * 60, clock).replace(':00 ', ' ');

/** From one time to another. AM or PM is written once when both share it. */
export function formatSpan(from: number, to: number, clock: Clock): string {
  const start = formatMinute(from, clock);
  const shared = clock === '12' && half(from) === half(to) && to - from < 12 * 60;
  return `${shared ? start.slice(0, -3) : start} – ${formatMinute(to, clock)}`;
}

export function parseTime(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
