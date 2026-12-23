import { z } from 'zod';
import { goalColors } from '@/domain/goals/goal';
import { repeats } from '@/domain/schedule/blocks';

const localDate = z.iso.date();
const startMinute = z.number().int().min(0).max(1439);
const durationMin = z.number().int().min(5).max(1440);

export const createBlockSchema = z
  .strictObject({
    title: z
      .string()
      .trim()
      .min(1, 'Enter a title.')
      .max(120, 'Keep the title under 120 characters.'),
    notes: z
      .string()
      .trim()
      .max(2000, 'Keep the description under 2000 characters.')
      .nullable()
      .default(null),
    date: localDate,
    /** `null` for an all-day block. */
    startMinute: startMinute.nullable(),
    durationMin: durationMin.nullable(),
    repeat: z.enum(repeats).default('none'),
    milestoneId: z.string().nullable().default(null),
  })
  .refine((block) => (block.startMinute === null) === (block.durationMin === null), {
    error: 'A timed block needs both a start time and a length.',
  });

export const blockRangeSchema = z
  .object({ from: localDate, to: localDate })
  .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= 62 * 86_400_000, {
    error: 'Ask for up to two months at a time.',
  });

/** One appearance of a block on one day. */
export const blockSchema = z.object({
  id: z.string(),
  /** A repeating block: `id` is the series, shared by all its days. */
  repeating: z.boolean(),
  title: z.string(),
  notes: z.string().nullable(),
  date: localDate,
  startMinute: startMinute.nullable(),
  durationMin: durationMin.nullable(),
  color: z.enum(goalColors).nullable(),
});

export const blockListSchema = z.object({ blocks: z.array(blockSchema) });

export type CreateBlock = z.input<typeof createBlockSchema>;
export type Block = z.infer<typeof blockSchema>;
