import type { Session } from '@/contracts/sessions';
import { formatMinute, type Clock } from '@/domain/schedule/blocks';
import { clockAt } from '@/domain/sessions/time-zone';
import { dayFormat } from '../schedule/format';

/** When a session started, by the clock where it was started. */
export function formatStart(
  { startedAt, timeZone }: Pick<Session, 'startedAt' | 'timeZone'>,
  clock: Clock,
) {
  const { date, minute } = clockAt(Date.parse(startedAt), timeZone ?? undefined);
  return `${dayFormat.format(date)}, ${formatMinute(minute, clock)}`;
}
