import { createTimelapseSchema } from '@/contracts/timelapses';
import { apiRoute, readBody } from '@/server/api/http';
import { createTimelapse, listTimelapses } from '@/server/services/timelapses';

export const GET = apiRoute(async ({ userId }) =>
  Response.json({ timelapses: await listTimelapses(userId) }),
);

export const POST = apiRoute(async ({ userId, request }) => {
  const input = await readBody(request, createTimelapseSchema);
  const { timelapse, created } = await createTimelapse(userId, input);
  return Response.json({ timelapse }, { status: created ? 201 : 200 });
});
