import { updateSessionSchema } from '@/contracts/sessions';
import { apiRoute, noContent, readBody } from '@/server/api/http';
import { deleteSession, updateSession } from '@/server/services/sessions';

type Params = { sessionId: string };

export const PATCH = apiRoute<Params>(async ({ userId, request, params }) => {
  const changes = await readBody(request, updateSessionSchema);
  return Response.json({ session: await updateSession(userId, params.sessionId, changes) });
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteSession(userId, params.sessionId);
  return noContent();
});
