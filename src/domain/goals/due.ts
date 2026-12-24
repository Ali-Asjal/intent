import { daysBetween, type LocalDate } from '../schedule/calendar';

export type Due = 'overdue' | 'today' | 'tomorrow' | 'later';

/** How near a due date is, seen from `today`. */
export function dueState(date: LocalDate, today: LocalDate): Due {
  const days = daysBetween(today, date);
  if (days < 0) return 'overdue';
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'later';
}
