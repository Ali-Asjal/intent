import { timeZoneHeader } from '@/contracts/sign-in';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { mailTo, tokenIn } from './mail';

export const origin = 'http://localhost:3000';

// A different address for each sign-in, so tests don't share a rate limit.
let visitor = 0;
const nextAddress = () =>
  `10.${String(process.pid % 250)}.${String(Date.now() % 250)}.${String((visitor += 1))}`;

/** A request to Better Auth, as this site's own pages would send it. */
export function authRequest(
  path: string,
  { body, address = nextAddress(), headers = {} }: AuthRequestOptions = {},
) {
  const site = process.env.BETTER_AUTH_URL ?? origin;
  return new Request(`${site}/api/auth${path}`, {
    method: 'POST',
    headers: {
      origin: site,
      'x-forwarded-for': address,
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
}

type AuthRequestOptions = {
  body?: Record<string, unknown>;
  address?: string;
  headers?: Record<string, string>;
};

/** The cookies a browser would send after a response, given the ones it had before. */
export function cookiesOf(response: Response, before = '') {
  const cookies = new Map<string, string>();
  const keep = (pair = '') => {
    const name = pair.slice(0, pair.indexOf('='));
    // Setting a cookie to nothing deletes it, and whatever comes last counts.
    if (pair.endsWith('=')) cookies.delete(name);
    else if (name) cookies.set(name, pair);
  };
  before.split('; ').forEach(keep);
  response.headers.getSetCookie().forEach((value) => {
    keep(value.split(';')[0]);
  });
  return [...cookies.values()].join('; ');
}

async function signedIn(response: Response) {
  if (!response.ok) throw new Error(`Signing in failed with ${String(response.status)}`);
  const { user } = (await response.json()) as { user: { id: string } };
  return { id: user.id, cookie: cookiesOf(response) };
}

/** Without a time zone a guest gets sample goals only, which leaves the calendar empty. */
export async function createGuest(timeZone?: string) {
  const headers = timeZone ? { [timeZoneHeader]: timeZone } : undefined;
  return signedIn(await getAuth().handler(authRequest('/sign-in/anonymous', { headers })));
}

export const memberPassword = 'only for these tests';

/** An address that no one else has, at a domain that can't receive mail. */
export const newEmail = () => `${crypto.randomUUID()}@example.test`;

export const signUp = (email: string) => {
  const body = { name: 'Ada', email, password: memberPassword };
  return getAuth().handler(authRequest('/sign-up/email', { body }));
};

/** Presses the button on the page that a confirmation link opens. */
export function confirm(token: string) {
  const url = new URL(authRequest('/verify-email').url);
  url.searchParams.set('token', token);
  return getAuth().handler(new Request(url));
}

/** Someone who made an account, confirmed the address and signed in. */
export async function createMember(email = newEmail()) {
  const joined = await signUp(email);
  if (!joined.ok) throw new Error(`Signing up failed with ${String(joined.status)}`);
  const confirmed = await confirm(tokenIn((await mailTo(email)).at(-1)));
  if (!confirmed.ok) throw new Error(`Confirming failed with ${String(confirmed.status)}`);
  return { email, ...(await signInMember(email)) };
}

export async function signInMember(email: string, password = memberPassword) {
  return signedIn(
    await getAuth().handler(authRequest('/sign-in/email', { body: { email, password } })),
  );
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
