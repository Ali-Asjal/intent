import { byStartTime, weekdayOf } from './blocks';
import { addDays, type LocalDate } from './calendar';

export type Upcoming = { date: LocalDate; startMinute: number | null; title: string };

export type Horizon<Item> = { tomorrow: Item[]; thisWeek: Item[]; later: Item[] };

/**
 * Groups what is coming up. Today and earlier are left out. "This week" means the days after
 * tomorrow up to Sunday, so it is empty at the weekend.
 */
export function groupHorizon<Item extends Upcoming>(
  items: readonly Item[],
  today: LocalDate,
): Horizon<Item> {
  const tomorrow = addDays(today, 1);
  const sunday = addDays(today, 7 - weekdayOf(today));
  const result: Horizon<Item> = { tomorrow: [], thisWeek: [], later: [] };

  const upcoming = items
    .filter((item) => item.date > today)
    .sort((a, b) => a.date.localeCompare(b.date) || byStartTime(a, b));

  for (const item of upcoming) {
    if (item.date === tomorrow) result.tomorrow.push(item);
    else if (item.date <= sunday) result.thisWeek.push(item);
    else result.later.push(item);
  }
  return result;
}
