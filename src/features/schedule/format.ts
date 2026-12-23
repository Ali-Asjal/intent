import { formatMinute } from '@/domain/schedule/blocks';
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
export const weekdayName = formatter({ weekday: 'long' });

export function timeRange(startMinute: number | null, durationMin: number | null) {
  if (startMinute === null || durationMin === null) return 'All day';
  return `${formatMinute(startMinute)} – ${formatMinute(startMinute + durationMin)}`;
}
export const monthFormat = formatter({ month: 'long', year: 'numeric' });
export const fullDayFormat = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
