import type {
  Goal,
  Milestone,
  UpdateGoal,
  UpdateMilestone,
  createGoalSchema,
  createMilestoneSchema,
} from '@/contracts/goals';
import { toColor, type GoalStatus } from '@/domain/goals/goal';
import { isReordering } from '@/domain/goals/order';
import { nextOccurrence } from '@/domain/schedule/recurrence';
import type { z } from 'zod';
import { db } from '../db/client';
import type {
  Goal as GoalRow,
  Milestone as MilestoneRow,
  Prisma,
} from '../db/generated/prisma/client';
import { toDate, toLocalDate } from './dates';
import { InvalidRequestError, NotFoundError } from './errors';
import { requireRoom, requireRoomForMilestone } from './limits';
import { removeMilestoneEntries } from './milestone-entries';

// Every function takes the signed-in user's ID and puts it in every query.

const inOrder = [{ position: 'asc' }, { id: 'asc' }] as const;

// Leaves out fields the caller didn't send.
const optionalDate = (date: string | null | undefined) =>
  date === undefined ? undefined : date === null ? null : toDate(date);

/** What is planned for a milestone from `today` on. */
const plannedFrom = (today: string) =>
  ({
    timeBlocks: {
      // A skipped day of a repeat is not on the calendar.
      where: { isSkipped: false, localDate: { gte: toDate(today) } },
      select: { localDate: true, startMinute: true },
    },
    blockSeries: {
      where: { OR: [{ endsOn: null }, { endsOn: { gte: toDate(today) } }] },
      include: {
        // Skipped, or changed and so counted as a block of its own.
        changedDays: {
          where: { occurrenceDate: { gte: toDate(today) } },
          select: { occurrenceDate: true },
        },
      },
    },
  }) satisfies Prisma.MilestoneInclude;

type PlannedMilestone = Prisma.MilestoneGetPayload<{ include: ReturnType<typeof plannedFrom> }>;

function nextPlanned(row: PlannedMilestone, today: string): Milestone['next'] {
  const days = row.timeBlocks.map(({ localDate, startMinute }) => ({
    date: toLocalDate(localDate),
    startMinute,
  }));
  for (const { weekdays, startsOn, endsOn, startMinute, changedDays } of row.blockSeries) {
    const changed = changedDays.flatMap((day) =>
      day.occurrenceDate ? [toLocalDate(day.occurrenceDate)] : [],
    );
    const rule = {
      weekdays,
      startsOn: toLocalDate(startsOn),
      endsOn: endsOn && toLocalDate(endsOn),
    };
    const date = nextOccurrence(rule, today, new Set(changed));
    if (date) days.push({ date, startMinute });
  }
  days.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.startMinute ?? -1) - (b.startMinute ?? -1),
  );
  return days[0] ?? null;
}

function toMilestone(row: MilestoneRow, next: Milestone['next'] = null): Milestone {
  return {
    id: row.id,
    title: row.title,
    dueDate: row.dueDate && toLocalDate(row.dueDate),
    completedAt: row.completedAt?.toISOString() ?? null,
    next,
  };
}

function toGoal(row: GoalRow, milestones: Milestone[]): Goal {
  return {
    id: row.id,
    title: row.title,
    why: row.why,
    tag: row.tag,
    status: row.status,
    color: toColor(row.color) ?? 'indigo',
    targetDate: row.targetDate && toLocalDate(row.targetDate),
    milestones,
  };
}

async function nextGoalPosition(userId: string) {
  const { _max } = await db().goal.aggregate({ where: { userId }, _max: { position: true } });
  return (_max.position ?? -1) + 1;
}

export async function listGoals(userId: string, today = toLocalDate(new Date())): Promise<Goal[]> {
  const rows = await db().goal.findMany({
    where: { userId },
    orderBy: [...inOrder],
    include: {
      milestones: { where: { userId }, orderBy: [...inOrder], include: plannedFrom(today) },
    },
  });
  return rows.map(({ milestones, ...row }) =>
    toGoal(
      row,
      milestones.map((milestone) => toMilestone(milestone, nextPlanned(milestone, today))),
    ),
  );
}

export async function createGoal(
  userId: string,
  input: z.output<typeof createGoalSchema>,
): Promise<Goal> {
  await requireRoom(db(), userId, 'goals');
  const row = await db().goal.create({
    data: {
      ...input,
      userId,
      targetDate: optionalDate(input.targetDate),
      position: await nextGoalPosition(userId),
    },
  });
  return toGoal(row, []);
}

export async function updateGoal(userId: string, goalId: string, input: UpdateGoal) {
  const goal = await db().goal.findFirst({ where: { id: goalId, userId } });
  if (!goal) throw new NotFoundError();
  // A goal joins the end of the list it moves to.
  const moved = input.status !== undefined && input.status !== goal.status;
  await db().goal.updateMany({
    where: { id: goalId, userId },
    data: {
      ...input,
      targetDate: optionalDate(input.targetDate),
      position: moved ? await nextGoalPosition(userId) : undefined,
    },
  });
}

export async function deleteGoal(userId: string, goalId: string) {
  const goal = await requireGoal(userId, goalId);
  const milestones = await db().milestone.findMany({
    where: { userId, goalId },
    select: { id: true },
  });
  await db().$transaction([
    ...removeMilestoneEntries(
      userId,
      milestones.map((milestone) => milestone.id),
    ),
    // Its sessions stay in the history, and so does what kind of work they were.
    db().focusSession.updateMany({ where: { userId, goalId }, data: { tag: goal.tag } }),
    db().goal.deleteMany({ where: { id: goalId, userId } }),
  ]);
}

const staleOrder = 'The list has changed. Reload and try again.';

export async function reorderGoals(userId: string, status: GoalStatus, ids: string[]) {
  const current = await db().goal.findMany({ where: { userId, status }, select: { id: true } });
  if (
    !isReordering(
      current.map((goal) => goal.id),
      ids,
    )
  ) {
    throw new InvalidRequestError(staleOrder);
  }
  await db().$transaction(
    ids.map((id, position) => db().goal.updateMany({ where: { id, userId }, data: { position } })),
  );
}

async function requireGoal(userId: string, goalId: string) {
  const goal = await db().goal.findFirst({ where: { id: goalId, userId }, select: { tag: true } });
  if (!goal) throw new NotFoundError();
  return goal;
}

export async function createMilestone(
  userId: string,
  goalId: string,
  input: z.output<typeof createMilestoneSchema>,
): Promise<Milestone> {
  await requireGoal(userId, goalId);
  await requireRoomForMilestone(db(), userId, goalId);
  const { _max } = await db().milestone.aggregate({
    where: { userId, goalId },
    _max: { position: true },
  });
  const row = await db().milestone.create({
    data: {
      userId,
      goalId,
      title: input.title,
      dueDate: optionalDate(input.dueDate),
      position: (_max.position ?? -1) + 1,
    },
  });
  return toMilestone(row);
}

export async function updateMilestone(
  userId: string,
  milestoneId: string,
  { completed, dueDate, title }: UpdateMilestone,
) {
  const milestone = await db().milestone.findFirst({ where: { id: milestoneId, userId } });
  if (!milestone) throw new NotFoundError();
  await db().milestone.updateMany({
    where: { id: milestoneId, userId },
    data: {
      title,
      dueDate: optionalDate(dueDate),
      // Completing twice keeps the first completion time.
      completedAt:
        completed === undefined
          ? undefined
          : completed
            ? (milestone.completedAt ?? new Date())
            : null,
    },
  });
}

export async function deleteMilestone(userId: string, milestoneId: string) {
  const milestone = await db().milestone.findFirst({ where: { id: milestoneId, userId } });
  if (!milestone) throw new NotFoundError();
  await db().$transaction([
    ...removeMilestoneEntries(userId, [milestoneId]),
    db().milestone.deleteMany({ where: { id: milestoneId, userId } }),
  ]);
}

export async function reorderMilestones(userId: string, goalId: string, ids: string[]) {
  await requireGoal(userId, goalId);
  const current = await db().milestone.findMany({
    where: { userId, goalId },
    select: { id: true },
  });
  if (
    !isReordering(
      current.map((milestone) => milestone.id),
      ids,
    )
  ) {
    throw new InvalidRequestError(staleOrder);
  }
  await db().$transaction(
    ids.map((id, position) =>
      db().milestone.updateMany({ where: { id, userId, goalId }, data: { position } }),
    ),
  );
}
