import type { LocalDate } from '../schedule/calendar';

/** Whether this is a time zone known here, such as `Europe/London`. */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

// Making a formatter is slow, and a calendar needs the same one many times.
const formatters = new Map<string | undefined, Intl.DateTimeFormat>();

function formatterFor(timeZone: string | undefined) {
  const known = formatters.get(timeZone);
  if (known) return known;
  const made = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  formatters.set(timeZone, made);
  return made;
}

/** The day and the minute after midnight in a time zone, or in the visitor's own without one. */
export function clockAt(time: number, timeZone?: string): { date: LocalDate; minute: number } {
  const parts = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(time)
      .map(({ type, value }) => [type, value]),
  );
  return {
    date: `${String(parts.year)}-${String(parts.month)}-${String(parts.day)}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** The first moment after `time` that belongs to another day. */
export function nextDayStart(time: number, timeZone?: string): number {
  const { date } = clockAt(time, timeZone);
  // Searched for, because a day can be 23 or 25 hours long and need not begin at 00:00.
  let same = time;
  let next = time + 26 * 60 * 60_000;
  while (next - same > 1) {
    const middle = Math.floor((same + next) / 2);
    if (clockAt(middle, timeZone).date === date) same = middle;
    else next = middle;
  }
  return next;
}

/** The moment a clock in a time zone shows this day and minute. */
export function timeAt(date: LocalDate, minute: number, timeZone?: string): number {
  const wanted = Date.parse(`${date}T00:00:00Z`) + minute * 60_000;
  let time = wanted;
  // Corrected twice, because the first correction can cross a clock change.
  for (let step = 0; step < 2; step += 1) {
    const shown = clockAt(time, timeZone);
    time += wanted - (Date.parse(`${shown.date}T00:00:00Z`) + shown.minute * 60_000);
  }
  return time;
}
