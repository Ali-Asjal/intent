import { daysBetween, type LocalDate } from './calendar';

export type Spanning = {
  date: LocalDate;
  /** The last day, for a block covering more than one. */
  endDate?: LocalDate | null;
  startMinute: number | null;
};

export type Segment<Item> = {
  item: Item;
  /** Position of the first day shown, counted from the start of the row. */
  start: number;
  length: number;
  /** Which line of the row it sits on. */
  lane: number;
  /** Whether it carries on before or after the days of this row. */
  before: boolean;
  after: boolean;
};

export const lastDayOf = ({ date, endDate }: Pick<Spanning, 'date' | 'endDate'>) => endDate ?? date;

export const coversDay = (item: Pick<Spanning, 'date' | 'endDate'>, day: LocalDate) =>
  item.date <= day && day <= lastDayOf(item);

/**
 * Lays blocks out as bars across a row of consecutive days. Each takes the first line that is free
 * for all its days. Earlier and longer bars go first, then all-day before timed.
 */
export function layoutSpans<Item extends Spanning>(
  items: readonly Item[],
  days: readonly LocalDate[],
): Segment<Item>[] {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return [];

  const segments = items
    .filter((item) => item.date <= last && lastDayOf(item) >= first)
    .map((item) => {
      const from = item.date < first ? first : item.date;
      const to = lastDayOf(item) > last ? last : lastDayOf(item);
      return {
        item,
        start: daysBetween(first, from),
        length: daysBetween(from, to) + 1,
        lane: 0,
        before: item.date < first,
        after: lastDayOf(item) > last,
      };
    })
    .sort(
      (a, b) =>
        a.start - b.start ||
        b.length - a.length ||
        (a.item.startMinute ?? -1) - (b.item.startMinute ?? -1),
    );

  const taken: boolean[][] = [];
  for (const segment of segments) {
    const columns = Array.from({ length: segment.length }, (_, index) => segment.start + index);
    let lane = 0;
    while (columns.some((column) => taken[lane]?.[column])) lane += 1;
    const row = (taken[lane] ??= []);
    for (const column of columns) row[column] = true;
    segment.lane = lane;
  }
  return segments;
}
