import { z } from '@/contracts/zod';
import type { BlockRequest } from './requests';

const key = 'intent:outbox';
const outboxSchema = z.object({
  userId: z.string(),
  requests: z.array(
    z.object({
      method: z.enum(['POST', 'PATCH', 'DELETE']),
      path: z.string(),
      body: z.unknown().optional(),
    }),
  ),
});

/**
 * Keeps the changes the server hasn't confirmed yet, for this tab only. A page can be closed or
 * reloaded before they are sent, and the next one sends them again. Each is safe to repeat.
 */
export function keepOutbox(userId: string, requests: readonly BlockRequest[]) {
  try {
    if (requests.length === 0) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify({ userId, requests }));
  } catch {
    // Storage is blocked or full. The changes are still being sent.
  }
}

/** What the last page in this tab left unsent for this account. */
export function readOutbox(userId: string): BlockRequest[] {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    const outbox = outboxSchema.safeParse(stored).data;
    return outbox?.userId === userId ? outbox.requests : [];
  } catch {
    return [];
  }
}
