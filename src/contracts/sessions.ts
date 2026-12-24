import { tagSchema } from './goals';
import { z } from './zod';
import { goalColors } from '@/domain/goals/goal';
import { sessionStatuses } from '@/domain/sessions/session';
import { pomodoroLimits } from '@/domain/sessions/pomodoro';
import { isTimeZone } from '@/domain/sessions/time-zone';
import { timerModes } from '@/domain/sessions/timer';

const id = z.string().min(1).max(100);
const occurrence = z.strictObject({ seriesId: id, date: z.iso.date() });
/** One that isn't known here is dropped, so that a new name can't stop a session. */
const timeZone = z
  .string()
  .max(100)
  .nullable()
  .transform((name) => (name !== null && isTimeZone(name) ? name : null));
const minutes = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const pomodoro = z.strictObject({
  focusMinutes: minutes(pomodoroLimits.focusMinutes),
  breakMinutes: minutes(pomodoroLimits.breakMinutes),
  longBreakMinutes: minutes(pomodoroLimits.longBreakMinutes),
  longBreakEvery: minutes(pomodoroLimits.longBreakEvery),
});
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
    /** Used only without a goal. */
    tag: tagSchema.default(null),
    timeBlockId: id.nullable().default(null),
    occurrence: occurrence.nullable().default(null),
    /** How long the session is meant to last. Without it, as long as its block. */
    plannedMinutes: z.number().int().min(1).max(1440).nullable().default(null),
    /** Where the visitor is, such as `Europe/London`. */
    timeZone: timeZone.default(null),
    timerMode: z.enum(timerModes).default('STOPWATCH'),
    pomodoro: pomodoro.nullable().default(null),
  })
  .refine((input) => (input.timerMode === 'POMODORO') === (input.pomodoro !== null), {
    error: 'Only a pomodoro has rounds, and it needs them.',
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

/** `endedAt` is when a round ended, which can be before this is sent. */
export const pauseSessionSchema = z.strictObject({ endedAt: z.iso.datetime().optional() });

export const completeSessionSchema = z.strictObject({
  reflection: reflection.optional(),
  /** When the work really stopped, for a session that was left running. */
  endedAt: z.iso.datetime().optional(),
});
export const updateSessionSchema = z
  .strictObject({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(120, 'Keep the title under 120 characters.'),
    goalId: id.nullable(),
    /** Shows only while the session has no goal. */
    tag: tagSchema,
    reflection,
    /** Puts the session on a block, or takes it off with `null`. */
    timeBlockId: id.nullable(),
    /** The same for an unchanged day of a repeat. */
    occurrence,
    /** Says that frames are being saved. The footage itself never leaves the browser. */
    captureMode: z.literal('FRAMES'),
  })
  .partial()
  .refine((changes) => changes.timeBlockId === undefined || changes.occurrence === undefined, {
    error: 'Put a session on one block.',
  })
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
  timerMode: z.enum(timerModes),
  pomodoro: pomodoro.nullable(),
  timeZone,
  reflection: z.string().nullable(),
  timeBlockId: z.string().nullable(),
  goalId: z.string().nullable(),
  milestoneId: z.string().nullable(),
  goalTitle: z.string().nullable(),
  goalColor: z.enum(goalColors).nullable(),
  milestoneTitle: z.string().nullable(),
  /** Its goal's, or its own without a goal. */
  tag: z.string().nullable(),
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
