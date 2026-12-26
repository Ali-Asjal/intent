import type { LocalDate } from '@/domain/schedule/calendar';

// The dates carry no time zone, so format them in the zone they are parsed in.
function formatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return {
    format: (date: LocalDate) => format.format(new Date(`${date}T00:00:00Z`)),
    range: (from: LocalDate, to: LocalDate) =>
      format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`)),
  };
}

export const dayFormat = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
export const rangeFormat = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
/** A range without its year, for narrow screens. */
export const shortRangeFormat = formatter({ day: 'numeric', month: 'short' });

const shortMonth = formatter({ month: 'short' });
/** The month or months of a week, where its days have their dates beside them already. */
export const monthsOf = (from: LocalDate, to: LocalDate) =>
  from.slice(0, 7) === to.slice(0, 7)
    ? shortMonthFormat.format(from)
    : `${shortMonth.format(from)} – ${shortMonth.format(to)}`;

/** Where a new block starts when no time has been picked: the next full hour. */
export const nextHour = (now: Date) => Math.min(now.getHours() + 1, 23) * 60;

/** A day, or the first and last of several. */
export const daySpan = (date: LocalDate, endDate?: LocalDate | null) =>
  endDate ? `${dayFormat.format(date)} to ${dayFormat.format(endDate)}` : dayFormat.format(date);
export const monthFormat = formatter({ month: 'long', year: 'numeric' });
/** The same for narrow screens. */
export const shortMonthFormat = formatter({ month: 'short', year: 'numeric' });
export const weekdayFormat = formatter({ weekday: 'long' });
export const dayMonthFormat = formatter({ day: 'numeric', month: 'long' });
export const fullDayFormat = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
