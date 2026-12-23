import { updateGoalSchema } from '@/contracts/goals';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { deleteGoal, updateGoal } from '@/server/services/goals';

type Params = { goalId: string };

export const PATCH = apiRoute<Params>(async ({ userId, request, params }) => {
  await updateGoal(userId, params.goalId, await readBody(request, updateGoalSchema));
  return noContent();
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteGoal(userId, params.goalId);
  return noContent();
});
