import { blockSchema, updateBlockSchema } from '@/contracts/blocks';
import { z } from '@/contracts/zod';
import { goalColors } from '@/domain/goals/goal';
import { blockKinds, repeats } from '@/domain/schedule/blocks';
import type { BlockRequest } from './requests';

const key = 'intent:outbox';

const goalColor = z.enum(goalColors).nullable();
const scope = z.enum(['day', 'future', 'all']);

/** The form's fields for a new block. */
const values = z.object({
  title: z.string(),
  date: z.string(),
  endDate: z.string().nullable(),
  startMinute: z.number().nullable(),
  durationMin: z.number().nullable(),
  repeat: z.enum(repeats),
  weekdays: z.array(z.number()),
  kind: z.enum(blockKinds),
  color: goalColor,
  goalId: z.string().nullable(),
  milestoneId: z.string().nullable(),
  isImportant: z.boolean(),
  notes: z.string(),
});

/** What a request does to the calendar, as data, so that a later page can show it too. */
const changeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('new'),
    values,
    id: z.string(),
    milestoneId: z.string().nullable(),
    goalColor,
  }),
  z.object({
    type: z.literal('edit'),
    block: blockSchema,
    changes: updateBlockSchema,
    scope,
    nextId: z.string(),
    /** The colour of the goal it moves to, if it moves to one. */
    goalColor,
  }),
  z.object({ type: z.literal('toggle'), block: blockSchema, at: z.string() }),
  z.object({ type: z.literal('removal'), block: blockSchema, scope }),
  /** Takes back a block that was just added. */
  z.object({ type: z.literal('drop'), id: z.string() }),
]);

export type Change = z.infer<typeof changeSchema>;

const requestSchema = z.object({
  method: z.enum(['POST', 'PATCH', 'DELETE']),
  path: z.string(),
  body: z.unknown().optional(),
});

const unsentSchema = z.object({
  request: requestSchema,
  // A change that can't be read is still sent. It just doesn't show until it is saved.
  change: changeSchema.optional().catch(undefined),
});

export type Unsent = { request: BlockRequest; change?: Change };

const outboxSchema = z.union([
  z.object({ userId: z.string(), unsent: z.array(unsentSchema) }),
  // What an earlier version of the app kept, which a tab may still hold after an update.
  z
    .object({ userId: z.string(), requests: z.array(requestSchema) })
    .transform(({ userId, requests }) => ({
      userId,
      unsent: requests.map((request): Unsent => ({ request })),
    })),
]);

/**
 * Keeps the changes the server hasn't confirmed yet, for this tab only. A page can be closed or
 * reloaded before they are sent, and the next one sends them again. Each is safe to repeat.
 */
export function keepOutbox(userId: string, unsent: readonly Unsent[]) {
  try {
    if (unsent.length === 0) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify({ userId, unsent }));
  } catch {
    // Storage is blocked or full. The changes are still being sent.
  }
}

/** What the last page in this tab left unsent for this account. */
export function readOutbox(userId: string): Unsent[] {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    const outbox = outboxSchema.safeParse(stored).data;
    return outbox?.userId === userId ? outbox.unsent : [];
  } catch {
    return [];
  }
}
