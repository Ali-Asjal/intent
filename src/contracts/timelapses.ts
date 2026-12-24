import { z } from './zod';
import { aspectRatios } from '@/domain/timelapse/timelapse';

const side = z.number().int().min(2).max(4096);
const details = {
  id: z.uuid(),
  focusSessionId: z.string().min(1).max(100),
  /** A random name for the browser holding the file. */
  deviceId: z.uuid(),
  aspectRatio: z.enum(aspectRatios),
  width: side,
  height: side,
  fps: z.number().int().min(1).max(60),
  durationMs: z.number().int().min(1).max(86_400_000),
  sizeBytes: z.number().int().min(1).max(2_147_483_647),
  mimeType: z.enum(['video/mp4', 'video/webm']),
  renderer: z.enum(['webcodecs']),
};

export const createTimelapseSchema = z.strictObject(details);

export const timelapseSchema = z.object({ ...details, createdAt: z.iso.datetime() });
export const timelapseResponseSchema = z.object({ timelapse: timelapseSchema });
export const timelapseListSchema = z.object({ timelapses: z.array(timelapseSchema) });

export type CreateTimelapse = z.infer<typeof createTimelapseSchema>;
export type Timelapse = z.infer<typeof timelapseSchema>;
