import { datesInRange } from './blocks';
import { addDays, daysBetween, type LocalDate } from './calendar';

export type SeriesRule = {
  /** 1 = Monday, 7 = Sunday. */
  weekdays: readonly number[];
  startsOn: LocalDate;
  endsOn: LocalDate | null;
};

/**
 * A stored block. With a `seriesId` it is one day of that series which was changed or skipped,
 * and `occurrenceDate` says which day it replaces. `date` is where it is now.
 */
export type StoredBlock = {
  seriesId: string | null;
  occurrenceDate: LocalDate | null;
  date: LocalDate;
  /** The last day, for a block covering more than one. */
  endDate?: LocalDate | null;
  isSkipped: boolean;
};

export type Occurrence<Series, Block> =
  | { source: 'stored'; block: Block; date: LocalDate }
  | { source: 'series'; series: Series; date: LocalDate };

export function occursOn(rule: SeriesRule, date: LocalDate): boolean {
  return datesInRange(rule, date, date).length === 1;
}

/**
 * Whether one day of a repeat can take the rest to another weekday with it. On several weekdays it
 * can't: moving Monday to Tuesday would turn Monday to Friday into Tuesday to Saturday.
 */
export const canMoveDay = (weekdays: readonly number[]) => weekdays.length === 1;

/** How many days ahead to look. */
const longestSearch = 366;

/** The first day from `from` on which the series happens, passing over `without`. */
export function nextOccurrence(
  rule: SeriesRule,
  from: LocalDate,
  without: ReadonlySet<LocalDate>,
): LocalDate | null {
  const first = rule.startsOn > from ? rule.startsOn : from;
  return (
    datesInRange(rule, first, addDays(first, longestSearch)).find((date) => !without.has(date)) ??
    null
  );
}

/** Whether a repeating task was finished before this day, so there is nothing left to do on it. */
export const isAfterDone = (
  task: { seriesId: string | null; date: LocalDate },
  doneOn: LocalDate | null,
) => task.seriesId !== null && doneOn !== null && task.date > doneOn;

/**
 * Everything on the calendar from `from` to `to`, inclusive.
 *
 * `stored` must include each changed day whose old or new date is in the range: one moved out of
 * it still has to hide the original, and one moved into it has to appear.
 */
export function expandSchedule<
  Series extends SeriesRule & { id: string },
  Block extends StoredBlock,
>(
  series: readonly Series[],
  stored: readonly Block[],
  from: LocalDate,
  to: LocalDate,
): Occurrence<Series, Block>[] {
  const replaced = new Set(
    stored.flatMap((block) =>
      block.seriesId !== null && block.occurrenceDate !== null
        ? [`${block.seriesId}:${block.occurrenceDate}`]
        : [],
    ),
  );

  return [
    ...stored
      .filter(
        (block) => !block.isSkipped && (block.endDate ?? block.date) >= from && block.date <= to,
      )
      .map((block) => ({ source: 'stored' as const, block, date: block.date })),
    ...series.flatMap((one) =>
      datesInRange(one, from, to)
        .filter((date) => !replaced.has(`${one.id}:${date}`))
        .map((date) => ({ source: 'series' as const, series: one, date })),
    ),
  ];
}

export type SeriesSplit = {
  /** The new last day of the old series, or `null` when nothing of it is left. */
  oldEndsOn: LocalDate | null;
  next: { weekdays: number[]; startsOn: LocalDate; endsOn: LocalDate | null };
  /** Days that every later occurrence moves by. */
  shift: number;
};

/**
 * Changing a day and all that follow ends the series and starts a new one, so history stays.
 * Moving the chosen day to `newDate` moves the whole pattern by the same number of days.
 */
export function splitSeries(rule: SeriesRule, from: LocalDate, newDate: LocalDate): SeriesSplit {
  const shift = daysBetween(from, newDate);
  // When moving earlier, the old series must stop before the new one starts.
  const lastOld = addDays(newDate < from ? newDate : from, -1);

  return {
    shift,
    oldEndsOn: lastOld >= rule.startsOn ? lastOld : null,
    next: {
      weekdays: rule.weekdays
        .map((weekday) => ((((weekday - 1 + shift) % 7) + 7) % 7) + 1)
        .sort((a, b) => a - b),
      startsOn: newDate,
      endsOn: rule.endsOn === null ? null : addDays(rule.endsOn, shift),
    },
  };
}
