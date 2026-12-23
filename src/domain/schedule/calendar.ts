/** A calendar day as `YYYY-MM-DD`, with no time zone. */
export type LocalDate = string;

export function toLocalDate(date: Date): LocalDate {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

// UTC has no daylight saving changes, so every day is the same length.
export function addDays(date: LocalDate, days: number): LocalDate {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** The seven days of the week containing `date`, starting on Monday. */
export function weekOf(date: LocalDate): LocalDate[] {
  const daysSinceMonday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(date, -daysSinceMonday);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** Whole days from `from` to `to`, negative when `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
