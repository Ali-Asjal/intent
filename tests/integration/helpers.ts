import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';

export const origin = 'http://localhost:3000';

// A different address for each sign-in, so tests don't share a rate limit.
let visitor = 0;
const nextAddress = () =>
  `10.${String(process.pid % 250)}.${String(Date.now() % 250)}.${String((visitor += 1))}`;

export function signInRequest(address = nextAddress()) {
  return new Request(`${process.env.BETTER_AUTH_URL ?? origin}/api/auth/sign-in/anonymous`, {
    method: 'POST',
    headers: {
      origin: process.env.BETTER_AUTH_URL ?? origin,
      'x-forwarded-for': address,
    },
  });
}

export async function createGuest() {
  const response = await getAuth().handler(signInRequest());
  if (!response.ok) throw new Error(`Guest sign-in failed with ${String(response.status)}`);
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const { user } = (await response.json()) as { user: { id: string } };
  return { id: user.id, cookie };
}

export async function deleteUsers(ids: string[]) {
  await db().user.deleteMany({ where: { id: { in: ids } } });
}

type Handler<Params> = (
  request: Request,
  context: { params: Promise<Params> },
) => Promise<Response>;

type CallOptions<Params> = {
  cookie?: string;
  method?: string;
  body?: unknown;
  params?: Params;
  headers?: Record<string, string>;
};

export function call<Params>(
  handler: Handler<Params>,
  { cookie, method = 'GET', body, params, headers }: CallOptions<Params> = {},
) {
  const request = new Request(`${origin}/api/v1`, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...headers },
    body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body),
  });
  return handler(request, { params: Promise.resolve(params ?? ({} as Params)) });
}
