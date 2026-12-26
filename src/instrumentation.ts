import type { Instrumentation } from 'next';
import { logError } from './server/log';

/** Errors that no handler caught, such as a page that failed to render. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const id = request.headers['x-vercel-id'];
  logError('request', error, {
    // The pattern. `request.path` can carry a token from a mailed link.
    route: context.routePath,
    method: request.method,
    request: typeof id === 'string' ? id : undefined,
  });
};
