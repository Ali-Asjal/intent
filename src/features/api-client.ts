import type { QueryClient } from '@tanstack/react-query';
import { z } from 'zod';

const problemSchema = z.object({ error: z.string() });

/** Calls `/api/v1` and throws the server's message if the request fails. */
export async function send(
  path: string,
  method = 'GET',
  body?: unknown,
  { keepalive = false } = {},
): Promise<Response> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    // Finishes even if the page is closed or reloaded meanwhile.
    keepalive,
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

/** Fetches these lists again after a change. */
export function refresh(queryClient: QueryClient, keys: string[]) {
  return Promise.all(
    keys.map(async (key) => {
      // A first load that began before the change would otherwise be kept as the answer.
      await queryClient.cancelQueries({ queryKey: [key] });
      await queryClient.invalidateQueries({ queryKey: [key] });
    }),
  );
}
