import type { Session } from '@/contracts/sessions';
import { toLocalDate, weekOf } from '@/domain/schedule/calendar';

export const periods = ['Today', 'This week', 'This month', 'All time'] as const;
export type Period = (typeof periods)[number];

/** Local midnight at the start of the period, or `undefined` for all time. */
export function periodStart(period: Period, today: Date): Date | undefined {
  if (period === 'All time') return undefined;
  if (period === 'Today') return today;
  const date = toLocalDate(today);
  const first = period === 'This week' ? (weekOf(date)[0] ?? date) : `${date.slice(0, 7)}-01`;
  return new Date(`${first}T00:00:00`);
}

/** The sessions with time in a period, those still running included. */
export const sessionsSince = (sessions: readonly Session[], start: Date | undefined) =>
  sessions.filter(
    (session) => !start || !session.endedAt || Date.parse(session.endedAt) >= start.getTime(),
  );

/** The end of a sentence that says there is nothing. */
export const emptyWords = (period: Period) =>
  period === 'All time' ? 'yet' : period.toLowerCase();
