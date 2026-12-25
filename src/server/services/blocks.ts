import type { z } from 'zod';
import {
  longestSpan,
  type Block,
  type createBlockSchema,
  type UpdateBlock,
  type UpdateSeries,
} from '@/contracts/blocks';
import { toColor } from '@/domain/goals/goal';
import { byStartTime, weekdaysFor } from '@/domain/schedule/blocks';
import { addDays, daysBetween } from '@/domain/schedule/calendar';
import { dayMinutes } from '@/domain/schedule/layout';
import { canMoveDay, expandSchedule, occursOn, splitSeries } from '@/domain/schedule/recurrence';
import { db, isDuplicate, type Database } from '../db/client';
import type {
  BlockSeries as SeriesRow,
  TimeBlock as BlockRow,
} from '../db/generated/prisma/client';
import { toDate, toLocalDate } from './dates';
import { InvalidRequestError, NotFoundError } from './errors';
import { requireRoom, requireRoomForMilestone } from './limits';
import { resolveLinks } from './links';

// Every function takes the signed-in user's ID and puts it in every query.

const withLinks = {
  goal: { select: { color: true } },
  milestone: { select: { title: true, completedAt: true } },
} as const;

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
  color: row.color,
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
      where: {
        userId,
        OR: [
          { localDate: inRange },
          { occurrenceDate: inRange },
          // Covering several days, having started before the range.
          { localDate: { lt: toDate(from) }, endDate: { gte: toDate(from) } },
        ],
      },
      include: { ...withLinks, series: { select: { weekdays: true } } },
    }),
    db().blockSeries.findMany({
      where: {
        userId,
        startsOn: { lte: toDate(to) },
        OR: [{ endsOn: null }, { endsOn: { gte: toDate(from) } }],
      },
      include: withLinks,
    }),
  ]);

  const occurrences = expandSchedule(
    series.map((row) => ({ id: row.id, ...ruleOf(row), row })),
    stored.map((row) => ({
      seriesId: row.seriesId,
      occurrenceDate: row.occurrenceDate && toLocalDate(row.occurrenceDate),
      date: toLocalDate(row.localDate),
      endDate: row.endDate && toLocalDate(row.endDate),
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
        // A task is its milestone, so it takes that title and is done when the milestone is.
        title: row.kind === 'TASK' ? (row.milestone?.title ?? row.title) : row.title,
        completed: row.kind === 'TASK' && row.milestone?.completedAt != null,
        completedAt:
          row.kind === 'TASK' ? (row.milestone?.completedAt?.toISOString() ?? null) : null,
        date: occurrence.date,
        color: toColor(row.color),
        goalColor: toColor(row.goal?.color),
        ...(occurrence.source === 'stored'
          ? {
              seriesId: occurrence.block.seriesId,
              weekdays: occurrence.block.row.series?.weekdays ?? [],
              endDate: occurrence.block.endDate ?? null,
              occurrenceDate: occurrence.block.occurrenceDate,
              isImportant: occurrence.block.row.isImportant,
            }
          : {
              seriesId: row.id,
              weekdays: occurrence.series.row.weekdays,
              occurrenceDate: occurrence.date,
              endDate: null,
              isImportant: false,
            }),
      };
    })
    .sort(byStartTime);
}

export async function createBlock(userId: string, input: z.output<typeof createBlockSchema>) {
  const { id, newMilestoneId, date, endDate, repeat, weekdays, isImportant, ...rest } = input;
  const { goalId, milestoneId, ...fields } = rest;
  // Together, so that a task that can't be saved leaves no milestone behind.
  const save = db().$transaction(async (tx) => {
    const links = await resolveLinks(
      tx,
      userId,
      { goalId: null, milestoneId: null },
      { goalId: goalId ?? undefined, milestoneId: milestoneId ?? undefined },
    );
    const data = { ...fields, ...links, id, userId };
    // A new task becomes a new milestone on its goal.
    if (data.kind === 'TASK' && data.milestoneId === null) {
      data.milestoneId = await addMilestone(tx, userId, data.goalId, data.title, newMilestoneId);
    }

    await requireRoom(tx, userId, repeat === 'none' ? 'blocks' : 'repeats');
    if (repeat === 'none') {
      await tx.timeBlock.create({
        data: {
          ...data,
          isImportant,
          localDate: toDate(date),
          endDate: endDate !== null && endDate > date ? toDate(endDate) : null,
        },
      });
    } else {
      await tx.blockSeries.create({
        data: { ...data, startsOn: toDate(date), weekdays: weekdaysFor(repeat, date, weekdays) },
      });
    }
  });

  try {
    await save;
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Sent twice, which is fine, unless the ID belongs to something else.
    const where = { id, userId };
    const saved =
      (await db().timeBlock.findFirst({ where })) ?? (await db().blockSeries.findFirst({ where }));
    if (!id || !saved) throw new NotFoundError();
  }
}

async function addMilestone(
  tx: Database,
  userId: string,
  goalId: string | null,
  title: string,
  newId?: string,
) {
  if (goalId === null) throw new InvalidRequestError('Choose a goal for this task.');
  await requireRoomForMilestone(tx, userId, goalId);
  const { _max } = await tx.milestone.aggregate({
    where: { userId, goalId },
    _max: { position: true },
  });
  const { id } = await tx.milestone.create({
    data: { id: newId, userId, goalId, title, position: (_max.position ?? -1) + 1 },
    select: { id: true },
  });
  return id;
}

/** Keeps a task's milestone in step with an edit to the task. */
async function syncMilestone(
  tx: Database,
  userId: string,
  current: ReturnType<typeof contentOf>,
  next: ReturnType<typeof contentOf>,
  changes: UpdateBlock,
) {
  if (next.kind !== 'TASK') return next.milestoneId;
  const { milestoneId: id, goalId } = current;

  // Moving a task to another goal takes its milestone along, rather than leaving a copy behind.
  const target = next.goalId;
  const moved = goalId !== null && target !== null && target !== goalId;
  if (current.kind === 'TASK' && id !== null && moved && !changes.milestoneId) {
    await tx.milestone.updateMany({ where: { id, userId }, data: { goalId: target } });
    await tx.timeBlock.updateMany({
      where: { userId, milestoneId: id },
      data: { goalId: target },
    });
    await tx.blockSeries.updateMany({
      where: { userId, milestoneId: id },
      data: { goalId: target },
    });
    await tx.focusSession.updateMany({
      where: { userId, milestoneId: id },
      data: { goalId: target },
    });
    return id;
  }

  if (next.milestoneId === null) return addMilestone(tx, userId, next.goalId, next.title);

  if (changes.title !== undefined && next.milestoneId === id) {
    await tx.milestone.updateMany({
      where: { id: next.milestoneId, userId },
      data: { title: changes.title },
    });
  }
  return next.milestoneId;
}

/** Applies `changes` to what is stored, then checks the result is still a sensible block. */
async function merge(
  tx: Database,
  userId: string,
  current: ReturnType<typeof contentOf>,
  { goalId, milestoneId, ...changes }: UpdateBlock,
) {
  const next = {
    title: changes.title ?? current.title,
    notes: changes.notes === undefined ? current.notes : changes.notes,
    kind: changes.kind ?? current.kind,
    color: changes.color === undefined ? current.color : changes.color,
    startMinute: changes.startMinute === undefined ? current.startMinute : changes.startMinute,
    durationMin: changes.durationMin === undefined ? current.durationMin : changes.durationMin,
    ...(await resolveLinks(tx, userId, current, { goalId, milestoneId })),
  };
  const timesChanged = changes.startMinute !== undefined;
  if (timesChanged && (next.startMinute ?? 0) + (next.durationMin ?? 0) > dayMinutes) {
    throw new InvalidRequestError('A block must end by midnight.');
  }
  next.milestoneId = await syncMilestone(tx, userId, current, next, {
    ...changes,
    goalId,
    milestoneId,
  });
  return next;
}

async function requireBlock(tx: Database, userId: string, id: string) {
  const block = await tx.timeBlock.findFirst({ where: { id, userId, isSkipped: false } });
  if (!block) throw new NotFoundError();
  return block;
}

/** The last day after `changes`. A block that moves takes its length with it. */
function endAfter(block: BlockRow, changes: UpdateBlock, startMinute: number | null) {
  const before = toLocalDate(block.localDate);
  const date = changes.date ?? before;
  if (startMinute !== null || block.seriesId) {
    if (changes.endDate) {
      throw new InvalidRequestError('Only a single all-day block can cover several days.');
    }
    return null;
  }
  const end =
    changes.endDate !== undefined
      ? changes.endDate
      : block.endDate && addDays(toLocalDate(block.endDate), daysBetween(before, date));
  if (!end || end === date) return null;
  if (end < date || daysBetween(date, end) > longestSpan) {
    throw new InvalidRequestError('The last day must be within a year after the first.');
  }
  return toDate(end);
}

export const updateBlock = (userId: string, id: string, changes: UpdateBlock) =>
  db().$transaction((tx) => changeBlock(tx, userId, id, changes));

async function changeBlock(tx: Database, userId: string, id: string, changes: UpdateBlock) {
  const block = await requireBlock(tx, userId, id);
  // Checked before `merge`, which can add or rename a milestone.
  const startMinute = changes.startMinute === undefined ? block.startMinute : changes.startMinute;
  const endDate = endAfter(block, changes, startMinute);
  await tx.timeBlock.updateMany({
    where: { id, userId },
    data: {
      ...(await merge(tx, userId, contentOf(block), changes)),
      endDate,
      localDate: changes.date && toDate(changes.date),
      isImportant: changes.isImportant,
    },
  });
}

export async function deleteBlock(userId: string, id: string) {
  const block = await requireBlock(db(), userId, id);
  // Deleting a changed day outright would bring the original day back.
  if (block.seriesId) {
    await db().timeBlock.updateMany({ where: { id, userId }, data: { isSkipped: true } });
  } else {
    await db().timeBlock.deleteMany({ where: { id, userId } });
  }
}

/** The series, and the stored row for one of its days if that day has been changed. */
async function requireOccurrence(tx: Database, userId: string, seriesId: string, date: string) {
  const series = await tx.blockSeries.findFirst({ where: { id: seriesId, userId } });
  if (!series) throw new NotFoundError();
  const stored = await tx.timeBlock.findFirst({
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
  const change = () =>
    db().$transaction(async (tx) => {
      const { series, stored } = await requireOccurrence(tx, userId, seriesId, date);
      if (stored) {
        await changeBlock(tx, userId, stored.id, changes);
        return;
      }
      if (changes.endDate) throw new InvalidRequestError('A repeating block covers one day.');
      await requireRoom(tx, userId, 'blocks');

      await tx.timeBlock.create({
        data: {
          ...(await merge(tx, userId, contentOf(series), changes)),
          userId,
          seriesId,
          occurrenceDate: toDate(date),
          localDate: toDate(changes.date ?? date),
          isImportant: changes.isImportant,
        },
      });
    });

  try {
    await change();
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Another request saved this day first, so this one now changes what it saved.
    await change();
  }
}

/**
 * The stored block for one day of a repeat, saving the day first if it has none. A session needs
 * a block of its own to link to, so that the link lasts.
 */
export async function ensureOccurrenceBlock(userId: string, seriesId: string, date: string) {
  const { series, stored } = await requireOccurrence(db(), userId, seriesId, date);
  if (stored) return { id: stored.id };
  await requireRoom(db(), userId, 'blocks');
  // An upsert, so that two requests at once save the day only once.
  return db().timeBlock.upsert({
    where: { seriesId_occurrenceDate: { seriesId, occurrenceDate: toDate(date) } },
    update: {},
    create: {
      ...contentOf(series),
      userId,
      seriesId,
      occurrenceDate: toDate(date),
      localDate: toDate(date),
    },
    select: { id: true },
  });
}

export async function skipOccurrence(userId: string, seriesId: string, date: string) {
  const { series, stored } = await requireOccurrence(db(), userId, seriesId, date);
  if (stored) return deleteBlock(userId, stored.id);
  await requireRoom(db(), userId, 'blocks');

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

/** Applies `changes` to every day of a series, including those already changed on their own. */
async function updateEveryDay(
  tx: Database,
  userId: string,
  series: SeriesRow,
  from: string,
  newDate: string | undefined,
  changes: UpdateBlock,
) {
  const shift = daysBetween(from, newDate ?? from);
  const start = toLocalDate(series.startsOn);
  // Moving the whole series is a split at its first day, with nothing left behind.
  const moved = splitSeries(ruleOf(series), start, addDays(start, shift)).next;
  const next = await merge(tx, userId, contentOf(series), changes);
  const days = await tx.timeBlock.findMany({
    where: { userId, seriesId: series.id },
    include: { _count: { select: { focusSessions: true } } },
    // Shifted one at a time, so the day furthest along the shift has to make room first.
    orderBy: { occurrenceDate: shift > 0 ? 'desc' : 'asc' },
  });

  // Only what was edited, so a day keeps the other things changed on it.
  const edited = {
    title: changes.title === undefined ? undefined : next.title,
    notes: changes.notes === undefined ? undefined : next.notes,
    kind: changes.kind,
    color: changes.color,
    ...(changes.goalId === undefined && changes.milestoneId === undefined
      ? {}
      : { goalId: next.goalId, milestoneId: next.milestoneId }),
  };
  const times = { startMinute: changes.startMinute, durationMin: changes.durationMin };

  await tx.blockSeries.updateMany({
    where: { id: series.id, userId },
    data: {
      ...next,
      weekdays: moved.weekdays,
      startsOn: toDate(moved.startsOn),
      endsOn: moved.endsOn === null ? null : toDate(moved.endsOn),
    },
  });
  for (const day of days) {
    if (!day.occurrenceDate) continue;
    const was = toLocalDate(day.occurrenceDate);
    const at = toLocalDate(day.localDate);
    // A day with sessions keeps the time it was planned for, or planned and actual time could no
    // longer be compared. The day being edited is changed as asked.
    const worked = day._count.focusSessions > 0 && was !== from;
    // A day moved on its own stays where it is, unless it is the one being moved.
    const date =
      was === from && newDate ? newDate : at === was && !worked ? addDays(at, shift) : at;
    await tx.timeBlock.updateMany({
      where: { id: day.id, userId },
      data: {
        ...edited,
        ...(worked ? {} : times),
        occurrenceDate: toDate(addDays(was, shift)),
        localDate: toDate(date),
      },
    });
  }
}

export async function updateSeries(userId: string, seriesId: string, input: UpdateSeries) {
  try {
    await changeSeries(userId, seriesId, input);
  } catch (error) {
    // The ID offered for the new series is taken.
    if (isDuplicate(error)) throw new NotFoundError();
    throw error;
  }
}

const changeSeries = (
  userId: string,
  seriesId: string,
  { from, all, nextId, date: newDate, ...changes }: UpdateSeries,
) =>
  db().$transaction(async (tx) => {
    const { series, stored } = await requireOccurrence(tx, userId, seriesId, from);
    if (newDate !== undefined && newDate !== from && !canMoveDay(series.weekdays)) {
      throw new InvalidRequestError('Only one day of this repeat can move to another day.');
    }
    if (all) await updateEveryDay(tx, userId, series, from, newDate, changes);
    else await updateFollowing(tx, userId, { series, stored, from, newDate, nextId, changes });
  });

/** Ends the series the day before `from`, and starts a changed one there. */
async function updateFollowing(
  tx: Database,
  userId: string,
  {
    series,
    stored,
    from,
    newDate,
    nextId: chosenId,
    changes,
  }: {
    series: SeriesRow;
    stored: BlockRow | null;
    from: string;
    newDate: string | undefined;
    nextId: string | undefined;
    changes: UpdateBlock;
  },
) {
  const seriesId = series.id;
  const date = newDate ?? from;
  const split = splitSeries(ruleOf(series), from, date);
  const next = await merge(tx, userId, contentOf(stored ?? series), changes);
  // Later days that were changed or skipped stay that way, under the new series.
  const later = await tx.timeBlock.findMany({
    where: { userId, seriesId, occurrenceDate: { gt: toDate(from) } },
    select: { id: true, occurrenceDate: true },
  });
  // A day already moved on its own, or marked as important, has to stay a record of its own.
  // So does a day with sessions, which would otherwise lose their link to it.
  const worked =
    stored !== null &&
    (await tx.focusSession.count({ where: { userId, timeBlockId: stored.id } })) > 0;
  const keep =
    stored && (worked || stored.isImportant || toLocalDate(stored.localDate) !== from)
      ? stored
      : null;

  // A series that ends here is replaced, so the number stays the same.
  if (split.oldEndsOn !== null) await requireRoom(tx, userId, 'repeats');
  const { id: nextId } = await tx.blockSeries.create({
    data: {
      ...next,
      id: chosenId,
      userId,
      weekdays: split.next.weekdays,
      startsOn: toDate(split.next.startsOn),
      endsOn: split.next.endsOn === null ? null : toDate(split.next.endsOn),
    },
    select: { id: true },
  });
  for (const { id, occurrenceDate } of later) {
    if (!occurrenceDate) continue;
    await tx.timeBlock.updateMany({
      where: { id, userId },
      data: {
        seriesId: nextId,
        occurrenceDate: toDate(addDays(toLocalDate(occurrenceDate), split.shift)),
      },
    });
  }
  if (keep) {
    await tx.timeBlock.updateMany({
      where: { id: keep.id, userId },
      data: {
        ...next,
        seriesId: nextId,
        occurrenceDate: toDate(date),
        localDate: newDate ? toDate(newDate) : keep.localDate,
      },
    });
  } else {
    // The chosen day now comes from the new series.
    await tx.timeBlock.deleteMany({ where: { userId, seriesId, occurrenceDate: toDate(from) } });
  }
  if (split.oldEndsOn === null) {
    await tx.blockSeries.deleteMany({ where: { id: seriesId, userId } });
  } else {
    await tx.blockSeries.updateMany({
      where: { id: seriesId, userId },
      data: { endsOn: toDate(split.oldEndsOn) },
    });
  }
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
