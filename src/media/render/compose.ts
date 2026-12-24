/**
 * Draws one video frame at a time: reads a saved frame only when it is needed, and lets go of it
 * before reading the next, so that a long session never sits in memory.
 */
import { cropRect, sourceIndex, type Focus } from '@/domain/timelapse/timelapse';
import type { FrameStore } from '../storage/frame-store';
import { RenderError } from './renderer';

export type SourceImage = { width: number; height: number; close: () => void };

type Options<Image extends SourceImage> = {
  store: Pick<FrameStore, 'frame'>;
  sessionId: string;
  /** The saved frames' numbers, in order. */
  keys: readonly number[];
  outputCount: number;
  width: number;
  height: number;
  focus: Focus;
  decode: (image: Blob) => Promise<Image>;
  draw: (image: Image, crop: ReturnType<typeof cropRect>) => void;
  /** Encodes what has been drawn as the video frame at this position. */
  emit: (position: number, capturedAt: number) => Promise<void>;
};

export async function composeFrames<Image extends SourceImage>({
  store,
  sessionId,
  keys,
  outputCount,
  width,
  height,
  focus,
  decode,
  draw,
  emit,
}: Options<Image>) {
  let image: Image | null = null;
  let current = -1;
  let capturedAt = 0;
  try {
    for (let position = 0; position < outputCount; position += 1) {
      const index = sourceIndex(position, outputCount, keys.length);
      if (image === null || index !== current) {
        image?.close();
        image = null;
        const key = keys[index];
        const frame = key === undefined ? null : await store.frame(sessionId, key);
        // Deleted while the video was being made.
        if (!frame) throw new RenderError('no-frames');
        image = await decode(frame.image);
        current = index;
        capturedAt = frame.capturedAt;
      }
      draw(image, cropRect(image.width, image.height, width, height, focus));
      await emit(position, capturedAt);
    }
  } finally {
    image?.close();
  }
}
