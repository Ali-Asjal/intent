import { z } from './zod';
import { goalColors } from '@/domain/goals/goal';
import { blockKinds, repeats } from '@/domain/schedule/blocks';
import { dayMinutes } from '@/domain/schedule/layout';

const localDate = z.iso.date();
const startMinute = z
  .number()
  .int()
  .min(0)
  .max(dayMinutes - 1);
const durationMin = z.number().int().min(5).max(dayMinutes);
const title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(120, 'Keep the title under 120 characters.');
const notes = z.string().trim().max(2000, 'Keep the description under 2000 characters.').nullable();
const id = z.string().min(1).max(100);

/** `startMinute` and `durationMin` are both `null` for an all-day block. */
const fields = {
  title,
  notes,
  kind: z.enum(blockKinds),
  /** `null` takes the colour of the goal, or of the type. */
  color: z.enum(goalColors).nullable(),
  date: localDate,
  startMinute: startMinute.nullable(),
  durationMin: durationMin.nullable(),
  goalId: id.nullable(),
  milestoneId: id.nullable(),
};

type Times = { startMinute?: number | null; durationMin?: number | null };

function hasBothTimes({ startMinute, durationMin }: Times) {
  if (startMinute === undefined && durationMin === undefined) return true;
  if (startMinute === undefined || durationMin === undefined) return false;
  return (startMinute === null) === (durationMin === null);
}

const fitsInDay = ({ startMinute, durationMin }: Times) =>
  (startMinute ?? 0) + (durationMin ?? 0) <= dayMinutes;

/** The longest a block covering several days can be. */
export const longestSpan = 366;

type Span = { date?: string; endDate?: string | null };

const endsAfterStart = ({ date, endDate }: Span) =>
  !date ||
  !endDate ||
  (endDate >= date && Date.parse(endDate) - Date.parse(date) <= longestSpan * 86_400_000);

const badEnd = { error: 'The last day must be within a year after the first.' };
const onlyAllDay = { error: 'Only an all-day block can cover several days.' };

const bothTimes = { error: 'A timed block needs both a start time and a length.' };
const inOneDay = { error: 'A block must end by midnight.' };

export const createBlockSchema = z
  .strictObject({
    ...fields,
    /** Made in the browser, so the block can be changed before the reply arrives. */
    id: z.uuid().optional(),
    /** The ID for the milestone that a new task adds to its goal. */
    newMilestoneId: z.uuid().optional(),
    notes: notes.default(null),
    kind: fields.kind.default('DEEP_WORK'),
    color: fields.color.default(null),
    goalId: fields.goalId.default(null),
    milestoneId: fields.milestoneId.default(null),
    isImportant: z.boolean().default(false),
    /** The last day of an all-day block covering several. */
    endDate: localDate.nullable().default(null),
    repeat: z.enum(repeats).default('none'),
    /** The days a weekly repeat falls on, 1 = Monday. Without any, the day of `date`. */
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  })
  .refine(hasBothTimes, bothTimes)
  .refine(fitsInDay, inOneDay)
  // A task is a milestone, so it needs a goal to belong to.
  .refine((block) => block.kind !== 'TASK' || block.goalId !== null || block.milestoneId !== null, {
    error: 'Choose a goal for this task.',
  })
  .refine(endsAfterStart, badEnd)
  .refine((block) => block.endDate === null || block.startMinute === null, onlyAllDay)
  .refine((block) => block.endDate === null || block.repeat === 'none', {
    error: 'A block covering several days cannot repeat.',
  })
  .refine((block) => block.weekdays === undefined || block.repeat === 'weekly', {
    error: 'Only a weekly repeat has its own weekdays.',
  })
  .refine((block) => block.repeat === 'none' || !block.isImportant, {
    error: 'Mark single days of a repeat as important, not the whole repeat.',
  });

/** Changes to a one-off block, or to one day of a repeat. */
export const updateBlockSchema = z
  .strictObject({ ...fields, isImportant: z.boolean(), endDate: localDate.nullable() })
  .partial()
  .refine(hasBothTimes, bothTimes)
  .refine(fitsInDay, inOneDay);

/**
 * Changes to the day `from` and every day after it, or with `all`, to every day. `date` is where
 * `from` moves to.
 */
export const updateSeriesSchema = z
  .strictObject(fields)
  .partial()
  .extend({
    from: localDate,
    all: z.boolean().optional(),
    /** The ID for the series that the following days move to. */
    nextId: z.uuid().optional(),
  })
  .refine(hasBothTimes, bothTimes)
  .refine(fitsInDay, inOneDay);

export const occurrenceDateSchema = localDate;

export const deleteSeriesSchema = z.object({ from: localDate.optional() });

export const blockRangeSchema = z
  .object({ from: localDate, to: localDate })
  .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 62 * 86_400_000, {
    error: 'Ask for up to two months at a time.',
  });

/** One appearance of a block on one day. */
export const blockSchema = z.object({
  /** The stored block, or the series for a day that has not been changed. */
  id: z.string(),
  seriesId: z.string().nullable(),
  /** The day of the series this is, even if it has been moved. */
  occurrenceDate: localDate.nullable(),
  title: z.string(),
  notes: z.string().nullable(),
  kind: z.enum(blockKinds),
  date: localDate,
  endDate: localDate.nullable(),
  startMinute: startMinute.nullable(),
  durationMin: durationMin.nullable(),
  isImportant: z.boolean(),
  /** A task whose milestone is done. */
  completed: z.boolean(),
  completedAt: z.iso.datetime().nullable(),
  /** The days its series repeats on, 1 = Monday. Empty for a one-off block. */
  weekdays: z.array(z.number().int()),
  goalId: z.string().nullable(),
  milestoneId: z.string().nullable(),
  color: z.enum(goalColors).nullable(),
  goalColor: z.enum(goalColors).nullable(),
});

export const blockListSchema = z.object({ blocks: z.array(blockSchema) });

export type CreateBlock = z.input<typeof createBlockSchema>;
export type UpdateBlock = z.infer<typeof updateBlockSchema>;
export type UpdateSeries = z.infer<typeof updateSeriesSchema>;
export type Block = z.infer<typeof blockSchema>;
