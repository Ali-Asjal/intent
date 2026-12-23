import { z } from 'zod';
import { goalColors } from '@/domain/goals/goal';
import { sessionStatuses } from '@/domain/sessions/session';

const id = z.string().min(1).max(100);
const reflection = z.string().trim().max(2000, 'Keep the note under 2000 characters.').nullable();

/**
 * Starts a session, unscheduled or on a block: `timeBlockId` for a one-off or changed day,
 * `occurrence` for an unchanged day of a repeat. The block then supplies the title and links.
 */
export const startSessionSchema = z
  .strictObject({
    /** Made in the browser, so that sending the request again starts nothing new. */
    id: z.uuid(),
    title: z.string().trim().max(120, 'Keep the title under 120 characters.').default(''),
    goalId: id.nullable().default(null),
    milestoneId: id.nullable().default(null),
    timeBlockId: id.nullable().default(null),
    occurrence: z.strictObject({ seriesId: id, date: z.iso.date() }).nullable().default(null),
    /** How long the session is meant to last. A block with a length supplies its own. */
    plannedMinutes: z.number().int().min(1).max(1440).nullable().default(null),
  })
  .refine((input) => input.timeBlockId === null || input.occurrence === null, {
    error: 'Start a session on one block.',
  })
  .refine(
    (input) =>
      (input.timeBlockId === null && input.occurrence === null) ||
      (input.goalId === null && input.milestoneId === null),
    { error: 'A session on a block takes its goal from the block.' },
  );

export const completeSessionSchema = z.strictObject({ reflection: reflection.optional() });
export const updateSessionSchema = z
  .strictObject({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(120, 'Keep the title under 120 characters.'),
    goalId: id.nullable(),
    reflection,
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { error: 'There is nothing to change.' });

/** Without `since`, every session. With it, those still running or ended at or after it. */
export const sessionListQuerySchema = z.object({ since: z.iso.datetime().optional() });

export const sessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(sessionStatuses),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
  plannedMinutes: z.number().int().nullable(),
  reflection: z.string().nullable(),
  timeBlockId: z.string().nullable(),
  goalId: z.string().nullable(),
  milestoneId: z.string().nullable(),
  goalTitle: z.string().nullable(),
  goalColor: z.enum(goalColors).nullable(),
  milestoneTitle: z.string().nullable(),
  segments: z.array(
    z.object({ startedAt: z.iso.datetime(), endedAt: z.iso.datetime().nullable() }),
  ),
});

export const sessionResponseSchema = z.object({ session: sessionSchema });

export const sessionListSchema = z.object({
  sessions: z.array(sessionSchema),
  /** The server's clock, so that a running timer is right even if the browser's is not. */
  now: z.iso.datetime(),
});

export type StartSession = z.input<typeof startSessionSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type UpdateSession = z.infer<typeof updateSessionSchema>;
