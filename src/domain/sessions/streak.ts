import { addDays, type LocalDate } from '../schedule/calendar';

/**
 * Days in a row with focused time, up to today. A day not yet worked doesn't break the run until
 * it is over.
 */
export function currentStreak(worked: ReadonlySet<LocalDate>, today: LocalDate): number {
  let day = worked.has(today) ? today : addDays(today, -1);
  let length = 0;
  while (worked.has(day)) {
    length += 1;
    day = addDays(day, -1);
  }
  return length;
}
