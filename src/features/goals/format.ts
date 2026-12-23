// The dates carry no time zone, so format them in the zone they are parsed in.
const format = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export const formatDate = (date: string) => format.format(new Date(`${date}T00:00:00Z`));
