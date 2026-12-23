import { horizonQuerySchema } from '@/contracts/horizon';
import { apiRoute, readQuery } from '@/server/api/http';
import { getHorizon } from '@/server/services/horizon';

export const GET = apiRoute(async ({ userId, request }) => {
  const { today } = readQuery(request, horizonQuerySchema);
  return Response.json(await getHorizon(userId, today));
});
