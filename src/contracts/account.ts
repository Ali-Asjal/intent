import { z } from './zod';
import { goalSchema } from './goals';
import { sessionSchema } from './sessions';
import { timelapseSchema } from './timelapses';

const time = z.iso.datetime();
const block = z.object({
  id: z.string(),
  title: z.string(),
  notes: z.string().nullable(),
  kind: z.string(),
  startMinute: z.number().int().nullable(),
  durationMin: z.number().int().nullable(),
  goalId: z.string().nullable(),
  milestoneId: z.string().nullable(),
});

/** Everything kept about an account, for its owner to download. */
export const accountExportSchema = z.object({
  exportedAt: time,
  account: z.object({ name: z.string(), email: z.string(), createdAt: time }),
  goals: z.array(goalSchema),
  blocks: z.array(
    block.extend({
      date: z.iso.date(),
      endDate: z.iso.date().nullable(),
      isImportant: z.boolean(),
      repeatId: z.string().nullable(),
      isSkipped: z.boolean(),
    }),
  ),
  repeats: z.array(
    block.extend({
      weekdays: z.array(z.number().int()),
      startsOn: z.iso.date(),
      endsOn: z.iso.date().nullable(),
    }),
  ),
  sessions: z.array(sessionSchema),
  /** Details only. The videos themselves are in the browser that made them. */
  timelapses: z.array(timelapseSchema),
});

export type AccountExport = z.infer<typeof accountExportSchema>;
