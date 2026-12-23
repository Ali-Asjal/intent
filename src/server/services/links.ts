import { goalColors, type GoalColor } from '@/domain/goals/goal';
import { db } from '../db/client';
import { InvalidRequestError, NotFoundError } from './errors';

export const colorOf = (goal: { color: string } | null): GoalColor | null =>
  goalColors.find((color) => color === goal?.color) ?? null;

export type Links = { goalId: string | null; milestoneId: string | null };

/**
 * The goal and milestone a block should point to after `changes`, checking that both belong to
 * the user. A block on a milestone is always on that milestone's goal.
 */
export async function resolveLinks(
  userId: string,
  current: Links,
  changes: Partial<Links>,
): Promise<Links> {
  const { goalId: newGoal, milestoneId: newMilestone } = changes;
  if (newGoal === undefined && newMilestone === undefined) {
    // Only the two links: callers spread this over other fields.
    return { goalId: current.goalId, milestoneId: current.milestoneId };
  }

  // Moving a block to another goal takes it off the old goal's milestone.
  const leftGoal = newGoal !== undefined && newGoal !== current.goalId;
  const milestoneId =
    newMilestone !== undefined ? newMilestone : leftGoal ? null : current.milestoneId;
  const goalId = newGoal !== undefined ? newGoal : current.goalId;

  if (milestoneId !== null) {
    const milestone = await db().milestone.findFirst({
      where: { id: milestoneId, userId },
      select: { goalId: true },
    });
    if (!milestone) throw new NotFoundError();
    if (newGoal !== undefined && newGoal !== null && newGoal !== milestone.goalId) {
      throw new InvalidRequestError('That milestone belongs to another goal.');
    }
    return { goalId: milestone.goalId, milestoneId };
  }

  if (goalId !== null) {
    const goal = await db().goal.findFirst({ where: { id: goalId, userId }, select: { id: true } });
    if (!goal) throw new NotFoundError();
  }
  return { goalId, milestoneId };
}
