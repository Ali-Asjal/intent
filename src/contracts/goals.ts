import { z } from './zod';
import { goalColors, goalStatuses } from '@/domain/goals/goal';
import { cleanTag, suggestedTags, tagLength } from '@/domain/goals/tag';

const title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(120, 'Keep the title under 120 characters.');
const why = z.string().trim().max(500, 'Keep the reason under 500 characters.');
const localDate = z.iso.date();
export const tagSchema = z
  .string()
  .trim()
  .max(tagLength, `Keep the tag under ${String(tagLength + 1)} characters.`)
  .nullable()
  .transform((tag) => (tag === null ? null : cleanTag(tag, suggestedTags)));

export const createGoalSchema = z.strictObject({
  title,
  why: why.nullable().default(null),
  tag: tagSchema.default(null),
  color: z.enum(goalColors).default('indigo'),
  targetDate: localDate.nullable().default(null),
});

export const updateGoalSchema = z
  .strictObject({
    title,
    why: why.nullable(),
    tag: tagSchema,
    color: z.enum(goalColors),
    targetDate: localDate.nullable(),
    status: z.enum(goalStatuses),
  })
  .partial();

export const createMilestoneSchema = z.strictObject({
  title,
  dueDate: localDate.nullable().default(null),
});

export const updateMilestoneSchema = z
  .strictObject({ title, dueDate: localDate.nullable(), completed: z.boolean() })
  .partial();

export const reorderSchema = z.strictObject({ ids: z.array(z.string()).min(1).max(500) });

export const reorderGoalsSchema = reorderSchema.extend({ status: z.enum(goalStatuses) });

export type CreateGoal = z.input<typeof createGoalSchema>;
export type UpdateGoal = z.infer<typeof updateGoalSchema>;
export type CreateMilestone = z.input<typeof createMilestoneSchema>;
export type UpdateMilestone = z.infer<typeof updateMilestoneSchema>;

/** `today` is the visitor's local date, which the server can't know. */
export const goalListQuerySchema = z.object({ today: localDate.optional() });

export const milestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  dueDate: localDate.nullable(),
  completedAt: z.iso.datetime().nullable(),
  /** When it is next on the calendar, from today on. */
  next: z.object({ date: localDate, startMinute: z.number().int().nullable() }).nullable(),
});

export const goalSchema = z.object({
  id: z.string(),
  title: z.string(),
  why: z.string().nullable(),
  tag: z.string().nullable(),
  status: z.enum(goalStatuses),
  color: z.enum(goalColors),
  targetDate: localDate.nullable(),
  milestones: z.array(milestoneSchema),
});

export const goalListSchema = z.object({ goals: z.array(goalSchema) });

export type Goal = z.infer<typeof goalSchema>;
export type Milestone = z.infer<typeof milestoneSchema>;
