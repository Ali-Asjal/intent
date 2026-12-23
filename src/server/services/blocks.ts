import type { z } from 'zod';
import type { Block, createBlockSchema, UpdateBlock, UpdateSeries } from '@/contracts/blocks';
import { byStartTime, weekdaysFor } from '@/domain/schedule/blocks';
import { addDays } from '@/domain/schedule/calendar';
import { dayMinutes } from '@/domain/schedule/layout';
import { expandSchedule, occursOn, splitSeries } from '@/domain/schedule/recurrence';
import { db } from '../db/client';
import type {
  BlockSeries as SeriesRow,
  TimeBlock as BlockRow,
} from '../db/generated/prisma/client';
import { toDate, toLocalDate } from './dates';
import { InvalidRequestError, NotFoundError } from './errors';
import { colorOf, resolveLinks } from './links';

// Every function takes the signed-in user's ID and puts it in every query.

const withColor = { goal: { select: { color: true } } } as const;

const ruleOf = (row: SeriesRow) => ({
  weekdays: row.weekdays,
  startsOn: toLocalDate(row.startsOn),
  endsOn: row.endsOn && toLocalDate(row.endsOn),
});

/** The fields a series and its days have in common. */
const contentOf = (row: SeriesRow | BlockRow) => ({
  title: row.title,
  notes: row.notes,
  kind: row.kind,
  startMinute: row.startMinute,
  durationMin: row.durationMin,
  goalId: row.goalId,
  milestoneId: row.milestoneId,
});

export async function listBlocks(userId: string, from: string, to: string): Promise<Block[]> {
  const inRange = { gte: toDate(from), lte: toDate(to) };
  const [stored, series] = await Promise.all([
    db().timeBlock.findMany({
      // A changed day matters if it is in the range now, or was before it moved.
      where: { userId, OR: [{ localDate: inRange }, { occurrenceDate: inRange }] },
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

  const occurrences = expandSchedule(
    series.map((row) => ({ id: row.id, ...ruleOf(row), row })),
    stored.map((row) => ({
      seriesId: row.seriesId,
      occurrenceDate: row.occurrenceDate && toLocalDate(row.occurrenceDate),
      date: toLocalDate(row.localDate),
      isSkipped: row.isSkipped,
      row,
    })),
    from,
    to,
  );

  return occurrences
    .map((occurrence): Block => {
      const row = occurrence.source === 'stored' ? occurrence.block.row : occurrence.series.row;
      return {
        ...contentOf(row),
        id: row.id,
        completed:
          occurrence.source === 'stored' &&
          row.kind === 'TASK' &&
          occurrence.block.row.completedAt !== null,
        date: occurrence.date,
        color: colorOf(row.goal),
        ...(occurrence.source === 'stored'
          ? {
              seriesId: occurrence.block.seriesId,
              occurrenceDate: occurrence.block.occurrenceDate,
              isImportant: occurrence.block.row.isImportant,
            }
          : { seriesId: row.id, occurrenceDate: occurrence.date, isImportant: false }),
      };
    })
    .sort(byStartTime);
}

export async function createBlock(userId: string, input: z.output<typeof createBlockSchema>) {
  const { date, repeat, isImportant, goalId, milestoneId, ...fields } = input;
  const links = await resolveLinks(
    userId,
    { goalId: null, milestoneId: null },
    { goalId: goalId ?? undefined, milestoneId: milestoneId ?? undefined },
  );
  const data = { ...fields, ...links, userId };

  if (repeat === 'none') {
    await db().timeBlock.create({ data: { ...data, isImportant, localDate: toDate(date) } });
  } else {
    await db().blockSeries.create({
      data: { ...data, startsOn: toDate(date), weekdays: weekdaysFor(repeat, date) },
    });
  }
}

/** Applies `changes` to what is stored, then checks the result is still a sensible block. */
async function merge(
  userId: string,
  current: ReturnType<typeof contentOf>,
  { goalId, milestoneId, ...changes }: UpdateBlock,
) {
  const next = {
    title: changes.title ?? current.title,
    notes: changes.notes === undefined ? current.notes : changes.notes,
    kind: changes.kind ?? current.kind,
    startMinute: changes.startMinute === undefined ? current.startMinute : changes.startMinute,
    durationMin: changes.durationMin === undefined ? current.durationMin : changes.durationMin,
    ...(await resolveLinks(userId, current, { goalId, milestoneId })),
  };
  const timesChanged = changes.startMinute !== undefined;
  if (timesChanged && (next.startMinute ?? 0) + (next.durationMin ?? 0) > dayMinutes) {
    throw new InvalidRequestError('A block must end by midnight.');
  }
  return next;
}

/** Ticking twice keeps the first time. `undefined` leaves it as it is. */
const completion = (completed: boolean | undefined, current: Date | null = null) =>
  completed === undefined ? undefined : completed ? (current ?? new Date()) : null;

async function requireBlock(userId: string, id: string) {
  const block = await db().timeBlock.findFirst({ where: { id, userId, isSkipped: false } });
  if (!block) throw new NotFoundError();
  return block;
}

export async function updateBlock(userId: string, id: string, changes: UpdateBlock) {
  const block = await requireBlock(userId, id);
  await db().timeBlock.updateMany({
    where: { id, userId },
    data: {
      ...(await merge(userId, contentOf(block), changes)),
      localDate: changes.date && toDate(changes.date),
      isImportant: changes.isImportant,
      completedAt: completion(changes.completed, block.completedAt),
    },
  });
}

export async function deleteBlock(userId: string, id: string) {
  const block = await requireBlock(userId, id);
  // Deleting a changed day outright would bring the original day back.
  if (block.seriesId) {
    await db().timeBlock.updateMany({ where: { id, userId }, data: { isSkipped: true } });
  } else {
    await db().timeBlock.deleteMany({ where: { id, userId } });
  }
}

/** The series, and the stored row for one of its days if that day has been changed. */
async function requireOccurrence(userId: string, seriesId: string, date: string) {
  const series = await db().blockSeries.findFirst({ where: { id: seriesId, userId } });
  if (!series) throw new NotFoundError();
  const stored = await db().timeBlock.findFirst({
    where: { seriesId, userId, occurrenceDate: toDate(date) },
  });
  if (stored?.isSkipped || (!stored && !occursOn(ruleOf(series), date))) throw new NotFoundError();
  return { series, stored };
}

export async function updateOccurrence(
  userId: string,
  seriesId: string,
  date: string,
  changes: UpdateBlock,
) {
  const { series, stored } = await requireOccurrence(userId, seriesId, date);
  if (stored) return updateBlock(userId, stored.id, changes);

  await db().timeBlock.create({
    data: {
      ...(await merge(userId, contentOf(series), changes)),
      userId,
      seriesId,
      occurrenceDate: toDate(date),
      localDate: toDate(changes.date ?? date),
      isImportant: changes.isImportant,
      completedAt: completion(changes.completed),
    },
  });
}

export async function skipOccurrence(userId: string, seriesId: string, date: string) {
  const { series, stored } = await requireOccurrence(userId, seriesId, date);
  if (stored) return deleteBlock(userId, stored.id);

  await db().timeBlock.create({
    data: {
      ...contentOf(series),
      userId,
      seriesId,
      occurrenceDate: toDate(date),
      localDate: toDate(date),
      isSkipped: true,
    },
  });
}

export async function updateSeries(
  userId: string,
  seriesId: string,
  { from, date: newDate, ...changes }: UpdateSeries,
) {
  const { series, stored } = await requireOccurrence(userId, seriesId, from);
  const date = newDate ?? from;
  const split = splitSeries(ruleOf(series), from, date);
  const next = await merge(userId, contentOf(stored ?? series), changes);
  // Later days that were changed or skipped stay that way, under the new series.
  const later = await db().timeBlock.findMany({
    where: { userId, seriesId, occurrenceDate: { gt: toDate(from) } },
    select: { id: true, occurrenceDate: true },
  });
  const nextId = crypto.randomUUID();
  // A day already moved on its own, ticked off or marked as important, has to stay a record of its own.
  const keep =
    stored && (stored.isImportant || stored.completedAt || toLocalDate(stored.localDate) !== from)
      ? stored
      : null;

  await db().$transaction([
    db().blockSeries.create({
      data: {
        ...next,
        id: nextId,
        userId,
        weekdays: split.next.weekdays,
        startsOn: toDate(split.next.startsOn),
        endsOn: split.next.endsOn === null ? null : toDate(split.next.endsOn),
      },
    }),
    ...later.flatMap(({ id, occurrenceDate }) =>
      occurrenceDate
        ? db().timeBlock.updateMany({
            where: { id, userId },
            data: {
              seriesId: nextId,
              occurrenceDate: toDate(addDays(toLocalDate(occurrenceDate), split.shift)),
            },
          })
        : [],
    ),
    // Otherwise the chosen day now comes from the new series.
    keep
      ? db().timeBlock.updateMany({
          where: { id: keep.id, userId },
          data: {
            ...next,
            seriesId: nextId,
            occurrenceDate: toDate(date),
            localDate: newDate ? toDate(newDate) : keep.localDate,
          },
        })
      : db().timeBlock.deleteMany({ where: { userId, seriesId, occurrenceDate: toDate(from) } }),
    split.oldEndsOn === null
      ? db().blockSeries.deleteMany({ where: { id: seriesId, userId } })
      : db().blockSeries.updateMany({
          where: { id: seriesId, userId },
          data: { endsOn: toDate(split.oldEndsOn) },
        }),
  ]);
}

/** Removes the whole series, or only the day `from` and those after it. */
export async function deleteSeries(userId: string, id: string, from?: string) {
  const series = await db().blockSeries.findFirst({ where: { id, userId } });
  if (!series) throw new NotFoundError();
  const lastKept = from && addDays(from, -1);

  if (!from || !lastKept || lastKept < toLocalDate(series.startsOn)) {
    await db().blockSeries.deleteMany({ where: { id, userId } });
    return;
  }
  if (series.endsOn && toLocalDate(series.endsOn) <= lastKept) return;
  await db().$transaction([
    db().timeBlock.deleteMany({
      where: { userId, seriesId: id, occurrenceDate: { gte: toDate(from) } },
    }),
    db().blockSeries.updateMany({ where: { id, userId }, data: { endsOn: toDate(lastKept) } }),
  ]);
}
