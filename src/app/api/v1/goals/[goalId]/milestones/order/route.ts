import { reorderSchema } from '@/contracts/goals';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { reorderMilestones } from '@/server/services/goals';

export const PUT = apiRoute<{ goalId: string }>(async ({ userId, request, params }) => {
  const { ids } = await readBody(request, reorderSchema);
  await reorderMilestones(userId, params.goalId, ids);
  return noContent();
});
