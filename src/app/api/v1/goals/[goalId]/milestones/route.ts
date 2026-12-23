import { createMilestoneSchema } from '@/contracts/goals';
import { apiRoute, readBody } from '@/server/api/http';
import { createMilestone } from '@/server/services/goals';

export const POST = apiRoute<{ goalId: string }>(async ({ userId, request, params }) => {
  const input = await readBody(request, createMilestoneSchema);
  return Response.json(await createMilestone(userId, params.goalId, input), { status: 201 });
});
