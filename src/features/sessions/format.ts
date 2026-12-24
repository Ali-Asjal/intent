import type { Session } from '@/contracts/sessions';

const formatters = new Map<string | null, Intl.DateTimeFormat>();

/** When a session started, by the clock where it was started. */
export function formatStart({ startedAt, timeZone }: Pick<Session, 'startedAt' | 'timeZone'>) {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone ?? undefined,
    });
    formatters.set(timeZone, format);
  }
  return format.format(new Date(startedAt));
}
