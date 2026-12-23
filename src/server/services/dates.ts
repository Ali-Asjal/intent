/** Date columns hold a plain day, read and written as midnight UTC. */
export const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const toLocalDate = (date: Date) => date.toISOString().slice(0, 10);
