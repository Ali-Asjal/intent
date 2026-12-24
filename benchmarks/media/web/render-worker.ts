// The WebCodecs renderer. FFmpeg.wasm brings its own worker.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } from 'mediabunny';
import { get, openDatabase } from './db.ts';
import type { RenderOptions } from './protocol.ts';

export type WorkerRender = { options: RenderOptions; run: string };
export type WorkerRendered = { video: ArrayBuffer } | { error: string };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerRender>) => void;
  postMessage: (message: WorkerRendered, transfer?: Transferable[]) => void;
};

async function render({ options, run }: WorkerRender): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(options.width, options.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas in the worker');
  const database = await openDatabase();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, {
    codec: 'avc',
    quality: new Quality({ bitrate: options.bitrate }),
  });
  output.addVideoTrack(source, { frameRate: options.fps });
  await output.start();
  for (let index = 0; index < options.frames; index += 1) {
    const blob = await get(database, 'frames', run, index);
    const image = await createImageBitmap(blob);
    context.drawImage(image, 0, 0, options.width, options.height);
    image.close();
    await source.add(index / options.fps, 1 / options.fps);
  }
  await output.finalize();
  if (!target.buffer) throw new Error('No video was made');
  return target.buffer;
}

scope.onmessage = (event) => {
  render(event.data).then(
    (video) => {
      scope.postMessage({ video }, [video]);
    },
    (error: unknown) => {
      scope.postMessage({ error: String(error) });
    },
  );
};
