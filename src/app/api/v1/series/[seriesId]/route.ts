import { apiRoute, noContent } from '@/server/api/http';
import { deleteSeries } from '@/server/services/blocks';

export const DELETE = apiRoute<{ seriesId: string }>(async ({ userId, params }) => {
  await deleteSeries(userId, params.seriesId);
  return noContent();
});
