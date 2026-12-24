import { createSampler } from '@/domain/capture/capture';
import type { Capture, FrameStore } from '../storage/frame-store';

type CameraFrame = Pick<VideoFrame, 'timestamp' | 'close'>;

/** Turns one camera frame into a picture. It must draw before it waits for anything. */
export type Encode<Frame> = (frame: Frame) => Promise<Blob>;

type Loop<Frame> = {
  reader: ReadableStreamDefaultReader<Frame>;
  encode: Encode<Frame>;
  store: Pick<FrameStore, 'add'>;
  sessionId: string;
  intervalMs: number;
  now: () => number;
  onSaved: (capture: Capture) => void;
};

/**
 * Keeps one frame each interval until the camera's stream ends. Every frame is closed, kept or
 * not: the camera stalls once a few are left open.
 */
export async function captureFrames<Frame extends CameraFrame>(loop: Loop<Frame>): Promise<void> {
  const { reader, encode, store, sessionId, now, onSaved } = loop;
  const sampler = createSampler(loop.intervalMs);
  for (;;) {
    const { value: frame, done } = await reader.read();
    if (done) return;
    let picture: Promise<Blob>;
    try {
      if (!sampler.take(frame.timestamp / 1000)) continue;
      // Drawn at once, so the frame can be closed while the picture is still being compressed.
      picture = encode(frame);
    } finally {
      frame.close();
    }
    const capture = await store.add(sessionId, await picture, now());
    sampler.setInterval(capture.intervalMs);
    onSaved(capture);
  }
}
