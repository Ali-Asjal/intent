import { reorderGoalsSchema } from '@/contracts/goals';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { reorderGoals } from '@/server/services/goals';

export const PUT = apiRoute(async ({ userId, request }) => {
  const { status, ids } = await readBody(request, reorderGoalsSchema);
  await reorderGoals(userId, status, ids);
  return noContent();
});
