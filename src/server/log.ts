/**
 * Server errors, one line of JSON each, so that they can be searched in the host's logs. A line
 * says where something failed and what kind of failure it was. It never holds an error's message,
 * which can quote what someone typed or their address.
 */

type Context = {
  /** The pattern of the route, such as `/api/v1/goals/[goalId]`, never an address as requested. */
  route?: string;
  method?: string;
  /** The host's ID for the request, to find its other lines. */
  request?: string | null;
};

/** A short word such as `P2002` or `UNAUTHORIZED`, and nothing that could be a sentence. */
const code = (value: unknown) =>
  typeof value === 'number' || (typeof value === 'string' && /^\w{1,40}$/.test(value))
    ? value
    : undefined;

/** The lines of a stack that name code. The ones before them repeat the message. */
function placesOf({ stack, message }: Error): string[] {
  if (!stack) return [];
  const start = message ? stack.indexOf(message) : 0;
  // Without finding the message there is no telling where it ends.
  if (start < 0) return [];
  return stack
    .slice(start + message.length)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '))
    .slice(0, 8);
}

export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { error: typeof error };
  const details = error as { code?: unknown; status?: unknown; meta?: { modelName?: unknown } };
  return {
    error: code(error.name) ?? 'Error',
    code: code(details.code),
    status: code(details.status),
    model: code(details.meta?.modelName),
    at: placesOf(error),
  };
}

export function logError(event: string, error: unknown, { route, method, request }: Context = {}) {
  console.error(
    JSON.stringify({
      event,
      route,
      method,
      request: request ?? undefined,
      ...describeError(error),
    }),
  );
}
