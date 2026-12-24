import { addDays, daysBetween, weekOf, type LocalDate } from '@/domain/schedule/calendar';
import { weekdayOf } from '@/domain/schedule/blocks';
import { clockAt, isTimeZone, timeAt } from '@/domain/sessions/time-zone';
import { db } from '../db/client';
import { toDate } from './dates';

const minute = 60_000;

/**
 * Gives a new guest something to explore. Dates are relative, so they never look stale. The
 * calendar needs to know where the visitor is, so without a time zone there are only goals.
 */
export async function addSampleData(userId: string, timeZone?: string | null, now = Date.now()) {
  const zone = timeZone && isTimeZone(timeZone) ? timeZone : null;
  const { date: today } = clockAt(now, zone ?? 'UTC');
  const inDays = (days: number) => toDate(addDays(today, days));

  const goals = [
    {
      title: 'Ship a portfolio project',
      why: 'Show what I can build from start to finish.',
      color: 'indigo',
      tag: 'Business',
      targetDate: inDays(60),
      milestones: [
        { title: 'Sketch the main screens', completedAt: new Date(now) },
        { title: 'Build the first working version', dueDate: inDays(14) },
        { title: 'Put it online', dueDate: inDays(45) },
      ],
    },
    {
      title: 'Run a 10K',
      why: 'More energy during the week.',
      color: 'teal',
      tag: 'Health',
      targetDate: inDays(90),
      milestones: [{ title: 'Run 5 km without stopping', dueDate: inDays(30) }],
    },
  ];

  const ids: string[] = [];
  for (const [position, { milestones, ...goal }] of goals.entries()) {
    const { id } = await db().goal.create({
      data: {
        ...goal,
        userId,
        position,
        milestones: {
          // The composite relation fills in `goalId` and `userId` from the goal.
          create: milestones.map((milestone, index) => ({ ...milestone, position: index })),
        },
      },
      select: { id: true },
    });
    ids.push(id);
  }

  const [project, running] = ids;
  if (zone && project && running) await addSampleWeek(userId, { project, running }, zone, now);
}

/** When each day's deep work really began and how long it lasted, by how many days ago it was. */
const worked = [
  { late: 4, minutes: 78, note: 'Got the data model down. The API is next.' },
  { late: 0, minutes: 90, note: null },
  { late: 12, minutes: 52, note: 'Slow start, but the login works.' },
] as const;

/** Last week and this one: deep work most mornings, a run twice a week, and one day missed. */
async function addSampleWeek(
  userId: string,
  goals: { project: string; running: string },
  timeZone: string,
  now: number,
) {
  const { date: today, minute: nowMinute } = clockAt(now, timeZone);
  const monday = weekOf(addDays(today, -7))[0] ?? today;
  const plan = { startMinute: 9 * 60, durationMin: 90 };

  const { id: seriesId } = await db().blockSeries.create({
    data: {
      ...plan,
      userId,
      title: 'Portfolio project',
      kind: 'DEEP_WORK',
      goalId: goals.project,
      weekdays: [1, 2, 3, 4, 5],
      startsOn: toDate(monday),
    },
    select: { id: true },
  });
  await db().blockSeries.create({
    data: {
      userId,
      title: 'Morning run',
      kind: 'EVENT',
      goalId: goals.running,
      weekdays: [2, 6],
      startMinute: 7 * 60 + 30,
      durationMin: 45,
      startsOn: toDate(monday),
    },
  });

  // Something still to do today, unless the day is nearly over.
  const later = Math.ceil((nowMinute + 1) / 60) * 60;
  if (later <= 21 * 60) {
    await db().timeBlock.create({
      data: {
        userId,
        title: 'Write the project README',
        kind: 'DEEP_WORK',
        goalId: goals.project,
        localDate: toDate(today),
        startMinute: later,
        durationMin: 60,
      },
    });
  }

  // The working days so far, the latest first. The second is left as missed. Today counts once its
  // work would be over, so that nobody is greeted by a missed morning.
  const before: LocalDate[] = [];
  const todayIsDone = nowMinute >= plan.startMinute + plan.durationMin + 15;
  for (let days = todayIsDone ? 0 : 1; days <= daysBetween(monday, today); days += 1) {
    const date = addDays(today, -days);
    if (weekdayOf(date) <= 5) before.push(date);
  }
  const days = before.filter((_, index) => index !== 1);

  for (const [index, date] of days.entries()) {
    const { late, minutes, note } = worked[index % worked.length] ?? worked[0];
    const startedAt = new Date(timeAt(date, plan.startMinute + late, timeZone));
    const endedAt = new Date(startedAt.getTime() + minutes * minute);
    await db().focusSession.create({
      data: {
        id: crypto.randomUUID(),
        title: 'Portfolio project',
        status: 'COMPLETED',
        startedAt,
        endedAt,
        timeZone,
        plannedMinutes: plan.durationMin,
        reflection: index < worked.length ? note : null,
        segments: { create: { startedAt, endedAt } },
        user: { connect: { id: userId } },
        goal: { connect: { id: goals.project } },
        timeBlock: {
          create: {
            ...plan,
            userId,
            title: 'Portfolio project',
            kind: 'DEEP_WORK',
            goalId: goals.project,
            seriesId,
            occurrenceDate: toDate(date),
            localDate: toDate(date),
          },
        },
      },
    });
  }
}
