import { bytesNeeded } from '@/domain/capture/capture';
import type { FrameStore } from '../storage/frame-store';
import { CaptureError, type EndReason, type FrameSource, type StartProblem } from './frame-source';
import type { FromWorker, ToWorker } from './messages';

// Chrome only offers this on the page, so the page hands the stream to the worker.
declare const MediaStreamTrackProcessor: new (options: { track: MediaStreamTrack }) => {
  readable: ReadableStream<VideoFrame>;
};

const lockName = 'intent:recording';

/** A finished recording is exported with WebCodecs, so there is no point starting without it. */
async function canExport() {
  for (const codec of ['avc1.640028', 'vp09.00.40.08']) {
    const config = { codec, width: 1920, height: 1080 };
    if ((await VideoEncoder.isConfigSupported(config)).supported) return true;
  }
  return false;
}

async function isSupported() {
  return (
    'MediaStreamTrackProcessor' in globalThis &&
    'VideoEncoder' in globalThis &&
    'OffscreenCanvas' in globalThis &&
    'indexedDB' in globalThis &&
    'locks' in navigator &&
    'mediaDevices' in navigator &&
    (await canExport())
  );
}

async function checkSpace(frameCount: number) {
  const { quota, usage = 0 } = await navigator.storage.estimate();
  if (quota !== undefined && quota - usage < bytesNeeded(frameCount)) {
    throw new CaptureError('no-space');
  }
  // Asks the browser not to clear the frames on its own. Recording goes ahead if it says no.
  await navigator.storage.persist();
}

/** Holds the one recording lock until the returned function is called, or the tab goes. */
function takeLock(): Promise<() => void> {
  return new Promise((resolve, reject) => {
    void navigator.locks.request(lockName, { ifAvailable: true }, (lock) => {
      if (!lock) {
        reject(new CaptureError('elsewhere'));
        return undefined;
      }
      return new Promise<void>((release) => {
        resolve(release);
      });
    });
  });
}

const cameraProblems: Record<string, StartProblem> = {
  NotAllowedError: 'denied',
  NotFoundError: 'no-camera',
  NotReadableError: 'camera-busy',
};

async function openCamera() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    throw new CaptureError(cameraProblems[name] ?? 'failed');
  }
}

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop();
};

/** Records the webcam in a worker, one tab at a time. */
export function createCameraSource(ownerId: string, store: FrameStore): FrameSource {
  return {
    async isBusy() {
      if (!('locks' in navigator)) return false;
      const { held = [] } = await navigator.locks.query();
      return held.some((lock) => lock.name === lockName);
    },

    async start(sessionId, { onFrame, onEnd }) {
      if (!(await isSupported())) throw new CaptureError('unsupported');
      const release = await takeLock();
      let stream: MediaStream | null = null;
      try {
        await checkSpace((await store.find(sessionId))?.frameCount ?? 0);
        stream = await openCamera();
        const camera = stream;
        const [track] = camera.getVideoTracks();
        if (!track) throw new CaptureError('no-camera');
        const { intervalMs } = await store.open(sessionId, Date.now());

        const worker = new Worker(new URL('./capture.worker.ts', import.meta.url), {
          type: 'module',
        });
        let stopping = false;
        let finished = () => {};
        const done = new Promise<void>((resolve) => {
          finished = resolve;
        });
        /** Lets go of the camera, worker and lock. */
        const close = () => {
          stopTracks(camera);
          worker.terminate();
          release();
          finished();
        };
        const ended = (reason: EndReason) => {
          close();
          if (!stopping) onEnd(reason);
        };
        worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
          if (data.type === 'saved') onFrame(data.capture);
          // A stream that ends unasked means the camera has gone.
          else ended(data.reason ?? 'disconnected');
        };
        worker.onerror = () => {
          ended('failed');
        };

        // An unplugged camera ends the track. The worker is told, in case its stream stays open.
        track.addEventListener('ended', () => {
          worker.postMessage({ type: 'stop' } satisfies ToWorker);
        });

        const frames = new MediaStreamTrackProcessor({ track }).readable;
        const message: ToWorker = { type: 'start', sessionId, ownerId, intervalMs, frames };
        worker.postMessage(message, [frames]);

        return {
          stream: camera,
          async stop() {
            stopping = true;
            worker.postMessage({ type: 'stop' } satisfies ToWorker);
            stopTracks(camera);
            // A worker that doesn't answer must not leave the lock held.
            const giveUp = setTimeout(close, 5000);
            await done;
            clearTimeout(giveUp);
          },
        };
      } catch (error) {
        if (stream) stopTracks(stream);
        release();
        throw error instanceof CaptureError ? error : new CaptureError('failed');
      }
    },
  };
}
