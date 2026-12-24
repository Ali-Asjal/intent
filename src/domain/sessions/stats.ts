/**
 * Adds focused time up for the statistics. Everything is worked out from one list of slices, so
 * that the totals, the graph and the calendar always agree.
 */
import { addDays, addMonths, daysBetween, weekOf, type LocalDate } from '../schedule/calendar';
import type { Segment } from './session';
import { clockAt } from './time-zone';

/** Focused time within one hour of one day, by the clock where the work was done. */
export type Slice = { date: LocalDate; hour: number; ms: number };

const minuteMs = 60_000;

/** Cuts a session's work at every full hour, and so at every midnight. */
export function slicesOf(segments: readonly Segment[], now: number, timeZone?: string): Slice[] {
  const slices: Slice[] = [];
  for (const { startedAt, endedAt } of segments) {
    const end = endedAt ?? now;
    let at = startedAt;
    while (at < end) {
      const { date, minute } = clockAt(at, timeZone);
      const nextHour = at - (at % minuteMs) + (60 - (minute % 60)) * minuteMs;
      const until = Math.min(end, nextHour);
      slices.push({ date, hour: Math.floor(minute / 60), ms: until - at });
      at = until;
    }
  }
  return slices;
}

export const frames = ['Day', 'Week', 'Month', 'All time'] as const;
export type Frame = (typeof frames)[number];

/** The first and last day shown. */
export type Range = { from: LocalDate; to: LocalDate };

/** `first` is the earliest day with any work. */
export function rangeOf(frame: Frame, date: LocalDate, first: LocalDate, today: LocalDate): Range {
  if (frame === 'Day') return { from: date, to: date };
  if (frame === 'Week') return { from: weekOf(date)[0] ?? date, to: weekOf(date)[6] ?? date };
  if (frame === 'Month') {
    const from = `${date.slice(0, 7)}-01`;
    return { from, to: addDays(addMonths(from, 1), -1) };
  }
  return { from: first < today ? first : today, to: today };
}

export const isWithin = (date: LocalDate, { from, to }: Range) => date >= from && date <= to;

/**
 * One bar of the graph. An hour of a day, a day of a week or month, or a month or year of all time.
 * `date` is its first day.
 */
export type Bar = { key: string; date: LocalDate; unit: 'hour' | 'day' | 'month' | 'year' };

/** More months than this are shown as years, so that the bars stay readable. */
const mostMonths = 24;
/** Fewer than this would leave one or two bars alone in the graph. */
const fewestMonths = 6;

export function barsOf(frame: Frame, { from, to }: Range): Bar[] {
  if (frame === 'Day') {
    return Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour),
      date: from,
      unit: 'hour' as const,
    }));
  }
  if (frame !== 'All time') {
    return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => {
      const date = addDays(from, index);
      return { key: date, date, unit: 'day' as const };
    });
  }
  const last = `${to.slice(0, 7)}-01`;
  const months: Bar[] = [];
  let date = last;
  while (date >= `${from.slice(0, 7)}-01` || months.length < fewestMonths) {
    months.unshift({ key: date.slice(0, 7), date, unit: 'month' });
    date = addMonths(date, -1);
  }
  if (months.length <= mostMonths) return months;
  const years = [...new Set(months.map((month) => month.key.slice(0, 4)))];
  return years.map((year) => ({ key: year, date: `${year}-01-01`, unit: 'year' }));
}

/** Which bar a slice belongs to. */
export const barKeyOf = ({ date, hour }: Slice, unit: Bar['unit']) =>
  unit === 'hour' ? String(hour) : unit === 'day' ? date : date.slice(0, unit === 'month' ? 7 : 4);

export function totalBy<Item extends { ms: number }, Key>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, number> {
  const totals = new Map<Key, number>();
  for (const item of items) {
    const key = keyOf(item);
    totals.set(key, (totals.get(key) ?? 0) + item.ms);
  }
  return totals;
}

const hourMs = 60 * minuteMs;
const steps = [5, 10, 15, 30].map((minutes) => minutes * minuteMs);

/** Round times for the side of the graph, from nothing to at least `most`, in up to four steps. */
export function axisTicks(most: number): number[] {
  let size = steps.find((one) => one * 4 >= most);
  for (let hours = 1; size === undefined; hours *= 2) {
    if (hours * hourMs * 4 >= most) size = hours * hourMs;
  }
  const count = Math.max(1, Math.ceil(most / size));
  return Array.from({ length: count + 1 }, (_, index) => index * size);
}

export type Best = { date: LocalDate; ms: number };

const highest = (totals: ReadonlyMap<LocalDate, number>): Best | null => {
  let best: Best | null = null;
  for (const [date, ms] of totals) if (!best || ms > best.ms) best = { date, ms };
  return best;
};

/** The day and the week, given by its Monday, with the most focused time. */
export const bestDay = (slices: readonly Slice[]) => highest(totalBy(slices, ({ date }) => date));
export const bestWeek = (slices: readonly Slice[]) =>
  highest(totalBy(slices, ({ date }) => weekOf(date)[0] ?? date));

/** The most days in a row ever worked. */
export function longestStreak(worked: ReadonlySet<LocalDate>): number {
  let longest = 0;
  for (const day of worked) {
    // Counted once for each run, from its first day.
    if (worked.has(addDays(day, -1))) continue;
    let length = 1;
    while (worked.has(addDays(day, length))) length += 1;
    longest = Math.max(longest, length);
  }
  return longest;
}
