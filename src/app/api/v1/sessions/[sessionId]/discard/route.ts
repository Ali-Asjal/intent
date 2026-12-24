import { apiRoute } from '@/server/api/http';
import { changeSession } from '@/server/services/sessions';

type Params = { sessionId: string };

export const POST = apiRoute<Params>(async ({ userId, params }) =>
  Response.json({ session: await changeSession(userId, params.sessionId, 'discard') }),
);
