import type { Horizon, HorizonItem } from '@/contracts/horizon';
import { groupHorizon } from '@/domain/schedule/horizon';
import { db } from '../db/client';
import { toDate, toLocalDate } from './dates';
import { colorOf } from './links';

/** Important blocks, milestone due dates and goal target dates after `today`. */
export async function getHorizon(userId: string, today: string): Promise<Horizon> {
  const after = { gt: toDate(today) };
  const goalFields = { select: { title: true, color: true } } as const;

  const [blocks, milestones, goals] = await Promise.all([
    db().timeBlock.findMany({
      where: { userId, isImportant: true, isSkipped: false, completedAt: null, localDate: after },
      include: { goal: goalFields },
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
      title: block.title,
      date: toLocalDate(block.localDate),
      startMinute: block.startMinute,
      goalTitle: block.goal?.title ?? null,
      color: colorOf(block.goal),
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
            color: colorOf(milestone.goal),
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
            color: colorOf(goal),
          }
        : [],
    ),
  ];

  return groupHorizon(items, today);
}
