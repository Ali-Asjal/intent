import { z } from 'zod';
import { currentUser } from '../auth/session';
import { logError } from '../log';
import { ConflictError, InvalidRequestError, NotFoundError } from '../services/errors';
import { countChange } from '../services/limits';

const problem = (status: number, error: string) => Response.json({ error }, { status });

// Cookies are sent automatically, so refuse changes that another site's page asked for.
function isCrossOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (request.method === 'GET' || origin === null) return false;
  const host = request.headers.get('host') ?? new URL(request.url).host;
  return URL.parse(origin)?.host !== host;
}

type Handler<Params> = (input: {
  userId: string;
  request: Request;
  params: Params;
}) => Promise<Response>;

/** Wraps an `/api/v1` handler with sign-in, origin, rate limit and error handling. */
export function apiRoute<Params = Record<string, never>>(handler: Handler<Params>) {
  return async (request: Request, context: { params: Promise<Params> }): Promise<Response> => {
    try {
      if (isCrossOrigin(request)) return problem(403, 'Cross-origin requests are not allowed.');
      const user = await currentUser(request.headers);
      if (!user) return problem(401, 'Sign in to continue.');
      const wait = request.method === 'GET' ? null : await countChange(user.id);
      if (wait !== null) {
        return Response.json(
          { error: 'Too many changes at once. Wait a moment and try again.' },
          { status: 429, headers: { 'retry-after': String(wait) } },
        );
      }
      return await handler({ userId: user.id, request, params: await context.params });
    } catch (error) {
      if (error instanceof InvalidRequestError) return problem(400, error.message);
      if (error instanceof NotFoundError) return problem(404, error.message);
      if (error instanceof ConflictError) return problem(409, error.message);
      logError('api', error, {
        route: await routeOf(request, context.params),
        method: request.method,
        request: request.headers.get('x-vercel-id'),
      });
      return problem(500, 'Something went wrong.');
    }
  };
}

/** The address with each of its IDs put back to the name it has in the route. */
async function routeOf(request: Request, params: Promise<unknown>) {
  const named = Object.entries((await params) as Record<string, string>);
  return new URL(request.url).pathname
    .split('/')
    .map((part) => {
      const found = named.find(([, value]) => value === part);
      return found ? `[${found[0]}]` : part;
    })
    .join('/');
}

export async function readBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  const body: unknown = await request.json().catch(() => {
    throw new InvalidRequestError('The request body must be JSON.');
  });
  return validate(body, schema);
}

export function readQuery<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): z.output<Schema> {
  return validate(Object.fromEntries(new URL(request.url).searchParams), schema);
}

function validate<Schema extends z.ZodType>(value: unknown, schema: Schema): z.output<Schema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new InvalidRequestError(result.error.issues[0]?.message ?? 'The request is not valid.');
  }
  return result.data;
}

export const noContent = () => new Response(null, { status: 204 });
