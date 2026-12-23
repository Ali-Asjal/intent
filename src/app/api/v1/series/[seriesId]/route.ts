import { deleteSeriesSchema, updateSeriesSchema } from '@/contracts/blocks';
import { apiRoute, noContent, readBody, readQuery } from '@/server/api/http';
import { deleteSeries, updateSeries } from '@/server/services/blocks';

export const PATCH = apiRoute<{ seriesId: string }>(async ({ userId, request, params }) => {
  await updateSeries(userId, params.seriesId, await readBody(request, updateSeriesSchema));
  return noContent();
});

export const DELETE = apiRoute<{ seriesId: string }>(async ({ userId, request, params }) => {
  const { from } = readQuery(request, deleteSeriesSchema);
  await deleteSeries(userId, params.seriesId, from);
  return noContent();
});
