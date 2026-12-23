import { createGoalSchema } from '@/contracts/goals';
import { apiRoute, readBody } from '@/server/api/http';
import { createGoal, listGoals } from '@/server/services/goals';

export const GET = apiRoute(async ({ userId }) =>
  Response.json({ goals: await listGoals(userId) }),
);

export const POST = apiRoute(async ({ userId, request }) => {
  const input = await readBody(request, createGoalSchema);
  return Response.json(await createGoal(userId, input), { status: 201 });
});
