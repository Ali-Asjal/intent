import type { Horizon, HorizonItem } from '@/contracts/horizon';
import { toColor } from '@/domain/goals/goal';
import { groupHorizon } from '@/domain/schedule/horizon';
import { db } from '../db/client';
import { toDate, toLocalDate } from './dates';

/** Important blocks, milestone due dates and goal target dates after `today`. */
export async function getHorizon(userId: string, today: string): Promise<Horizon> {
  const after = { gt: toDate(today) };
  const goalFields = { select: { title: true, color: true } } as const;

  const [blocks, milestones, goals] = await Promise.all([
    db().timeBlock.findMany({
      where: {
        userId,
        isImportant: true,
        isSkipped: false,
        localDate: after,
        // A finished task is no longer coming up.
        NOT: { kind: 'TASK', milestone: { completedAt: { not: null } } },
      },
      include: { goal: goalFields, milestone: { select: { title: true } } },
    }),
    db().milestone.findMany({
      where: { userId, completedAt: null, dueDate: after, goal: { status: 'ACTIVE' } },
      include: { goal: goalFields },
    }),
    db().goal.findMany({ where: { userId, status: 'ACTIVE', targetDate: after } }),
  ]);

  const items: HorizonItem[] = [
    ...blocks.map((block) => ({
      id: block.id,
      type: 'block' as const,
      title: block.kind === 'TASK' ? (block.milestone?.title ?? block.title) : block.title,
      date: toLocalDate(block.localDate),
      startMinute: block.startMinute,
      goalTitle: block.goal?.title ?? null,
      color: toColor(block.color) ?? toColor(block.goal?.color),
    })),
    ...milestones.flatMap((milestone) =>
      milestone.dueDate
        ? {
            id: milestone.id,
            type: 'milestone' as const,
            title: milestone.title,
            date: toLocalDate(milestone.dueDate),
            startMinute: null,
            goalTitle: milestone.goal.title,
            color: toColor(milestone.goal.color),
          }
        : [],
    ),
    ...goals.flatMap((goal) =>
      goal.targetDate
        ? {
            id: goal.id,
            type: 'goal' as const,
            title: goal.title,
            date: toLocalDate(goal.targetDate),
            startMinute: null,
            goalTitle: null,
            color: toColor(goal.color),
          }
        : [],
    ),
  ];

  return groupHorizon(items, today);
}
