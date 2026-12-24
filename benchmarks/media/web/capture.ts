import type { Sample } from '../stats.ts';
import { openDatabase, put, readRun } from './db.ts';
import type { StartCapture } from './frames-worker.ts';
import type { CaptureOptions, Progress } from './protocol.ts';

// Chrome only offers this on the page, so the page hands the stream to the worker.
declare const MediaStreamTrackProcessor: new (options: { track: MediaStreamTrack }) => {
  readable: ReadableStream<VideoFrame>;
};

type Event = Progress extends infer P
  ? P extends Progress
    ? Omit<P, 'visibility' | 'at'>
    : never
  : never;

function send(run: string, event: Event) {
  const body = JSON.stringify({ ...event, visibility: document.visibilityState, at: Date.now() });
  // `keepalive` is left out: it has a small size budget, and the page stays open anyway.
  void fetch(`/report/${run}`, { method: 'POST', body });
}

function recordFrames(run: string, track: MediaStreamTrack): () => Promise<void> {
  const worker = new Worker('/web/frames-worker.ts', { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Sample | { error: string }>) => {
    if ('error' in data) send(run, { kind: 'error', message: data.error });
    else send(run, { kind: 'sample', sample: data });
  };
  const frames = new MediaStreamTrackProcessor({ track }).readable;
  const start: StartCapture = { run, frames, intervalMs: 1000, quality: 0.8 };
  worker.postMessage(start, [frames]);
  return () => {
    track.stop();
    return Promise.resolve();
  };
}

async function recordVideo(
  run: string,
  stream: MediaStream,
  bitrate: number,
): Promise<() => Promise<void>> {
  const database = await openDatabase();
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  if (!mimeType) throw new Error('MediaRecorder cannot make WebM here');
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
  let index = 0;
  let writes = Promise.resolve();
  recorder.ondataavailable = ({ data }) => {
    const chunk = { index: index++, bytes: data.size };
    writes = writes.then(async () => {
      const savedAt = Date.now();
      await put(database, 'chunks', { run, index: chunk.index, savedAt, data });
      send(run, { kind: 'chunk', chunk: { ...chunk, savedAt } });
    });
  };
  recorder.start(1000);
  return async () => {
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.stop();
    await stopped;
    await writes;
    for (const track of stream.getTracks()) track.stop();
    // The file is uploaded so ffprobe can check for gaps inside it.
    const chunks = await readRun(database, 'chunks', run);
    const file = new Blob(chunks.map((chunk) => chunk.data));
    await fetch(`/upload/${run}/recording.webm`, { method: 'POST', body: file });
  };
}

/** Starts capturing and returns how to stop. The runner decides when. */
export async function startCapture(run: string, options: CaptureOptions) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      width: { exact: options.width },
      height: { exact: options.height },
      frameRate: { ideal: options.frameRate },
    },
  });
  const [track] = stream.getVideoTracks();
  if (!track) throw new Error('The camera gave no video');
  const { width, height, frameRate } = track.getSettings();
  // Only what the results need. Device IDs stay in the browser.
  send(run, { kind: 'start', settings: { width, height, frameRate } });
  track.onended = () => {
    send(run, { kind: 'error', message: 'The camera stopped' });
  };
  if (options.method === 'frames') return recordFrames(run, track);
  return recordVideo(run, stream, options.height >= 1080 ? 2_500_000 : 1_200_000);
}

/** What is still on disk after a crash. */
export async function recover(run: string) {
  const database = await openDatabase();
  const count = async (store: 'frames' | 'chunks') => {
    const records = await readRun(database, store, run);
    return { count: records.length, lastSavedAt: records.at(-1)?.savedAt ?? null };
  };
  return { frames: await count('frames'), chunks: await count('chunks') };
}
