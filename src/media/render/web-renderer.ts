import { createFrameStore } from '../storage/frame-store';
import { recordedShape } from './compose';
import type { FromRenderWorker, ToRenderWorker } from './messages';
import {
  RenderError,
  type Clip,
  type RenderedVideo,
  type RenderOptions,
  type TimelapseRenderer,
} from './renderer';

/** One worker for each video. Cancelling ends it, which frees the encoder and its memory. */
function runWorker(message: ToRenderWorker, { onProgress, signal }: RenderOptions = {}) {
  return new Promise<Clip | RenderedVideo>((resolve, reject) => {
    const cancelled = () => new DOMException('Cancelled', 'AbortError');
    if (signal?.aborted) {
      reject(cancelled());
      return;
    }
    const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => {
      worker.terminate();
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => {
      finish();
      reject(cancelled());
    };
    signal?.addEventListener('abort', abort);
    worker.onmessage = ({ data }: MessageEvent<FromRenderWorker>) => {
      if (data.type === 'progress') {
        onProgress?.(data.done);
        return;
      }
      finish();
      if (data.type === 'failed') reject(new RenderError(data.problem));
      else resolve(data.result);
    };
    worker.onerror = () => {
      finish();
      reject(new RenderError('failed'));
    };
    worker.postMessage(message);
  });
}

export const webRenderer: TimelapseRenderer = {
  async recordedShape({ sessionId, ownerId }) {
    const store = createFrameStore(ownerId);
    const found = await recordedShape(store, sessionId, (image) => createImageBitmap(image));
    return found?.shape ?? null;
  },
  // The worker answers with the kind it was asked for.
  makeClip: (request, options) => runWorker({ type: 'clip', request }, options) as Promise<Clip>,
  exportVideo: (request, options) => runWorker({ type: 'export', request }, options),
};
