import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Whether a request carries `CRON_SECRET`. Never without one, so a missing secret opens nothing. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization');
  if (!secret || !given) return false;
  // Compared as digests, which are always the same length and take the same time.
  return timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}
