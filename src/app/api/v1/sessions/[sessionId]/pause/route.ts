import { pauseSessionSchema } from '@/contracts/sessions';
import { apiRoute, readBody } from '@/server/api/http';
import { changeSession } from '@/server/services/sessions';

type Params = { sessionId: string };

export const POST = apiRoute<Params>(async ({ userId, request, params }) => {
  const details = request.headers.has('content-type')
    ? await readBody(request, pauseSessionSchema)
    : {};
  return Response.json({
    session: await changeSession(userId, params.sessionId, 'pause', details),
  });
});
