import { apiRoute, noContent } from '@/server/api/http';
import { deleteTimelapse } from '@/server/services/timelapses';

type Params = { timelapseId: string };

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteTimelapse(userId, params.timelapseId);
  return noContent();
});
