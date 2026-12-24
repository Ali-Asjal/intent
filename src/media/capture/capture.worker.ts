// Samples, compresses and saves frames away from the page, so a busy or hidden page can't stall it.
import { createFrameStore } from '../storage/frame-store';
import { captureFrames } from './capture-loop';
import type { FromWorker, ToWorker } from './messages';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToWorker>) => void;
  postMessage: (message: FromWorker) => void;
};

let reader: ReadableStreamDefaultReader<VideoFrame> | null = null;

async function capture({
  sessionId,
  ownerId,
  intervalMs,
  frames,
}: Extract<ToWorker, { type: 'start' }>) {
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas in the worker');
  reader = frames.getReader();
  await captureFrames({
    reader,
    encode: (frame) => {
      canvas.width = frame.displayWidth;
      canvas.height = frame.displayHeight;
      context.drawImage(frame, 0, 0);
      return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    },
    store: createFrameStore(ownerId),
    sessionId,
    intervalMs,
    now: Date.now,
    onSaved: (saved) => {
      scope.postMessage({ type: 'saved', capture: saved });
    },
  });
}

scope.onmessage = ({ data }) => {
  if (data.type === 'stop') {
    // Ends the loop after any frame being saved.
    void reader?.cancel();
    return;
  }
  capture(data).then(
    () => {
      scope.postMessage({ type: 'done' });
    },
    (error: unknown) => {
      const full = error instanceof DOMException && error.name === 'QuotaExceededError';
      // Only the reason: an error's text could carry something that shouldn't be logged.
      scope.postMessage({ type: 'done', reason: full ? 'storage-full' : 'failed' });
    },
  );
};
