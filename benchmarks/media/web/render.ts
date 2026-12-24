import { FFmpeg } from '@ffmpeg/ffmpeg';
import { get, openDatabase } from './db.ts';
import type { RenderOptions, RenderResult } from './protocol.ts';
import type { WorkerRender, WorkerRendered } from './render-worker.ts';
import type { WorkerSource, WorkerSourced } from './source-worker.ts';

interface Rendered {
  video: BlobPart;
  seconds: number;
  loadSeconds: number;
}

const since = (start: number) => (performance.now() - start) / 1000;

function writeSource(run: string, options: RenderOptions): Promise<number> {
  const worker = new Worker('/web/source-worker.ts', { type: 'module' });
  return new Promise<number>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<WorkerSourced>) => {
      if ('bytes' in data) resolve(data.bytes);
      else reject(new Error(data.error));
    };
    worker.onerror = () => {
      reject(new Error('The source worker failed to start'));
    };
    const { frames: count, width, height } = options;
    const message: WorkerSource = { run, count, width, height };
    worker.postMessage(message);
  }).finally(() => {
    worker.terminate();
  });
}

async function withWebCodecs(run: string, options: RenderOptions): Promise<Rendered> {
  const worker = new Worker('/web/render-worker.ts', { type: 'module' });
  const start = performance.now();
  try {
    const video = await new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<WorkerRendered>) => {
        if ('video' in data) resolve(data.video);
        else reject(new Error(data.error));
      };
      worker.onerror = () => {
        reject(new Error('The render worker failed to start'));
      };
      const message: WorkerRender = { options, run };
      worker.postMessage(message);
    });
    return { video, seconds: since(start), loadSeconds: 0 };
  } finally {
    worker.terminate();
  }
}

async function withFFmpeg(
  options: RenderOptions,
  frame: (index: number) => Promise<Blob>,
): Promise<Rendered> {
  const core = options.engine === 'ffmpeg-mt' ? 'core-mt' : 'core';
  const base = `/lib/@ffmpeg/${core}/dist/esm`;
  const ffmpeg = new FFmpeg();
  const loading = performance.now();
  await ffmpeg.load({
    coreURL: `${location.origin}${base}/ffmpeg-core.js`,
    wasmURL: `${location.origin}${base}/ffmpeg-core.wasm`,
  });
  const loadSeconds = since(loading);
  const start = performance.now();
  try {
    for (let index = 0; index < options.frames; index += 1) {
      const blob = await frame(index);
      const name = `f${String(index).padStart(5, '0')}.jpg`;
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
    }
    const code = await ffmpeg.exec([
      ...['-framerate', String(options.fps), '-i', 'f%05d.jpg'],
      ...['-c:v', 'libx264', '-preset', 'veryfast', '-b:v', String(options.bitrate)],
      ...['-pix_fmt', 'yuv420p', 'out.mp4'],
    ]);
    if (code !== 0) throw new Error(`FFmpeg ended with code ${String(code)}`);
    const data = await ffmpeg.readFile('out.mp4');
    if (typeof data === 'string') throw new Error('FFmpeg returned text');
    return { video: new Uint8Array(data), seconds: since(start), loadSeconds };
  } finally {
    ffmpeg.terminate();
  }
}

export async function render(run: string, options: RenderOptions): Promise<RenderResult> {
  const database = await openDatabase();
  const sourceBytes = await writeSource(run, options);
  const frame = (index: number) => get(database, 'frames', run, index);
  const rendered =
    options.engine === 'webcodecs'
      ? await withWebCodecs(run, options)
      : await withFFmpeg(options, frame);
  const video = new Blob([rendered.video]);
  await fetch(`/upload/${run}/render.mp4`, { method: 'POST', body: video });
  // A tenth of the source frames, for comparing picture quality outside the browser.
  for (let index = 0; index < options.frames; index += 10) {
    const name = `source-${String(index / 10).padStart(4, '0')}.jpg`;
    await fetch(`/upload/${run}/${name}`, { method: 'POST', body: await frame(index) });
  }
  return {
    seconds: rendered.seconds,
    loadSeconds: rendered.loadSeconds,
    bytes: video.size,
    averageSourceKB: sourceBytes / options.frames / 1024,
  };
}
