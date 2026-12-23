import { z } from 'zod';

const problemSchema = z.object({ error: z.string() });

/** Calls `/api/v1` and throws the server's message if the request fails. */
export async function send(path: string, method = 'GET', body?: unknown): Promise<Response> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.ok) return response;
  // The session has ended.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops cached account data
  if (response.status === 401) window.location.assign('/');
  const problem = problemSchema.safeParse(await response.json().catch(() => null));
  throw new Error(problem.success ? problem.data.error : 'Something went wrong.');
}
