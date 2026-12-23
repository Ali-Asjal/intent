import { completeSessionSchema } from '@/contracts/sessions';
import { apiRoute, readBody } from '@/server/api/http';
import { changeSession } from '@/server/services/sessions';

type Params = { sessionId: string };

export const POST = apiRoute<Params>(async ({ userId, request, params }) => {
  const details = await readBody(request, completeSessionSchema);
  const session = await changeSession(userId, params.sessionId, 'complete', details);
  return Response.json({ session });
});
