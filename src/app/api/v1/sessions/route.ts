import { sessionListQuerySchema, startSessionSchema } from '@/contracts/sessions';
import { apiRoute, readBody, readQuery } from '@/server/api/http';
import { listSessions, startSession } from '@/server/services/sessions';

export const GET = apiRoute(async ({ userId, request }) => {
  const { since } = readQuery(request, sessionListQuerySchema);
  const sessions = await listSessions(userId, since);
  return Response.json({ sessions, now: new Date().toISOString() });
});

export const POST = apiRoute(async ({ userId, request }) => {
  const input = await readBody(request, startSessionSchema);
  const { session, created } = await startSession(userId, input);
  return Response.json({ session }, { status: created ? 201 : 200 });
});
