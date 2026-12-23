import type { z } from 'zod';
import type { Block, createBlockSchema } from '@/contracts/blocks';
import { goalColors, type GoalColor } from '@/domain/goals/goal';
import { byStartTime, datesInRange, weekdaysFor } from '@/domain/schedule/blocks';
import { db } from '../db/client';
import { NotFoundError } from './errors';

// Every function takes the signed-in user's ID and puts it in every query.

const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
const toLocalDate = (date: Date) => date.toISOString().slice(0, 10);
const withColor = { goal: { select: { color: true } } } as const;
const colorOf = (goal: { color: string } | null): GoalColor | null =>
  goalColors.find((color) => color === goal?.color) ?? null;

export async function listBlocks(userId: string, from: string, to: string): Promise<Block[]> {
  const [single, series] = await Promise.all([
    db().timeBlock.findMany({
      where: { userId, localDate: { gte: toDate(from), lte: toDate(to) } },
      include: withColor,
    }),
    db().blockSeries.findMany({
      where: {
        userId,
        startsOn: { lte: toDate(to) },
        OR: [{ endsOn: null }, { endsOn: { gte: toDate(from) } }],
      },
      include: withColor,
    }),
  ]);

  const shared = (row: (typeof single)[number] | (typeof series)[number]) => ({
    id: row.id,
    title: row.title,
    notes: row.notes,
    startMinute: row.startMinute,
    durationMin: row.durationMin,
    color: colorOf(row.goal),
  });

  return [
    ...single.map((row) => ({
      ...shared(row),
      repeating: false,
      date: toLocalDate(row.localDate),
    })),
    // Repeats are worked out when read, not stored day by day.
    ...series.flatMap((row) =>
      datesInRange(
        {
          weekdays: row.weekdays,
          startsOn: toLocalDate(row.startsOn),
          endsOn: row.endsOn && toLocalDate(row.endsOn),
        },
        from,
        to,
      ).map((date) => ({ ...shared(row), repeating: true, date })),
    ),
  ].sort(byStartTime);
}

export async function createBlock(userId: string, input: z.output<typeof createBlockSchema>) {
  const { date, repeat, milestoneId, ...fields } = input;
  let goalId: string | null = null;
  if (milestoneId !== null) {
    const milestone = await db().milestone.findFirst({
      where: { id: milestoneId, userId },
      select: { goalId: true },
    });
    if (!milestone) throw new NotFoundError();
    goalId = milestone.goalId;
  }
  const data = { ...fields, userId, goalId, milestoneId };

  if (repeat === 'none') {
    await db().timeBlock.create({ data: { ...data, localDate: toDate(date) } });
  } else {
    await db().blockSeries.create({
      data: { ...data, startsOn: toDate(date), weekdays: weekdaysFor(repeat, date) },
    });
  }
}

export async function deleteBlock(userId: string, id: string) {
  const { count } = await db().timeBlock.deleteMany({ where: { id, userId } });
  if (count === 0) throw new NotFoundError();
}

export async function deleteSeries(userId: string, id: string) {
  const { count } = await db().blockSeries.deleteMany({ where: { id, userId } });
  if (count === 0) throw new NotFoundError();
}
