import { z } from 'zod';
import { blockColors } from '@/domain/schedule/blocks';

export const horizonQuerySchema = z.object({
  /** The visitor's local date, which the server can't know. */
  today: z.iso.date(),
});

export const horizonItemSchema = z.object({
  id: z.string(),
  type: z.enum(['block', 'milestone', 'goal']),
  title: z.string(),
  date: z.iso.date(),
  startMinute: z.number().int().nullable(),
  /** The goal a milestone or block belongs to. */
  goalTitle: z.string().nullable(),
  color: z.enum(blockColors).nullable(),
});

const items = z.array(horizonItemSchema);

export const horizonSchema = z.object({ tomorrow: items, thisWeek: items, later: items });

export type HorizonItem = z.infer<typeof horizonItemSchema>;
export type Horizon = z.infer<typeof horizonSchema>;
