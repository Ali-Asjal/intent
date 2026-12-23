import { updateMilestoneSchema } from '@/contracts/goals';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { deleteMilestone, updateMilestone } from '@/server/services/goals';

type Params = { milestoneId: string };

export const PATCH = apiRoute<Params>(async ({ userId, request, params }) => {
  const input = await readBody(request, updateMilestoneSchema);
  await updateMilestone(userId, params.milestoneId, input);
  return noContent();
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteMilestone(userId, params.milestoneId);
  return noContent();
});
