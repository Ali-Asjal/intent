// Encodes with WebCodecs away from the page, so that the app stays usable meanwhile.
import {
  BlobSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  Quality,
  VideoSampleSink,
  WEBM,
  WebMOutputFormat,
} from 'mediabunny';
import { clipFrameAt, editedFrameCount } from '@/domain/timelapse/edit';
import {
  bitrateFor,
  clipFrameCount,
  cropAxis,
  cropRect,
  fitRect,
  shapeOf,
  videoFps,
  videoSize,
} from '@/domain/timelapse/timelapse';
import { createFrameStore } from '../storage/frame-store';
import { composeFrames, recordedShape } from './compose';
import { drawExtras } from './draw';
import { loadWorkerFonts } from './fonts';
import type { FromRenderWorker, ToRenderWorker } from './messages';
import {
  RenderError,
  type Clip,
  type ClipRequest,
  type ExportRequest,
  type RenderedVideo,
} from './renderer';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToRenderWorker>) => void;
  postMessage: (message: FromRenderWorker) => void;
};

/** A canvas to draw each frame on, and the encoder that reads it. */
async function createEncoder(
  width: number,
  height: number,
  outputCount: number,
  { bitrate, keyFrameInterval }: { bitrate: number; keyFrameInterval: number },
) {
  // H.264 in MP4 plays everywhere. A browser without that encoder gets WebM.
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9'], { width, height });
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { alpha: false });
  if (!codec || !context) throw new RenderError('unsupported');

  const target = new BufferTarget();
  const format =
    codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat();
  const output = new Output({ format, target });
  const source = new CanvasSource(canvas, {
    codec,
    quality: new Quality({ bitrate }),
    keyFrameInterval,
  });
  output.addVideoTrack(source, { frameRate: videoFps });
  await output.start();
  const every = Math.max(1, Math.floor(outputCount / 100));

  return {
    canvas,
    context,
    /** Encodes what has been drawn. */
    async add(position: number) {
      // The source makes each `VideoFrame` from the canvas and closes it itself.
      await source.add(position / videoFps, 1 / videoFps);
      if (position % every === 0) {
        scope.postMessage({ type: 'progress', done: position / outputCount });
      }
    },
    async finish(): Promise<RenderedVideo> {
      await output.finalize();
      if (!target.buffer) throw new RenderError('failed');
      return {
        video: new Blob([target.buffer], { type: format.mimeType }),
        width,
        height,
        fps: videoFps,
        durationMs: Math.round((outputCount / videoFps) * 1000),
        mimeType: format.mimeType,
      };
    },
  };
}

/** A small copy of what is on the canvas, to show in the gallery. */
async function posterOf(canvas: OffscreenCanvas) {
  const width = 640;
  const small = new OffscreenCanvas(width, Math.round((width * canvas.height) / canvas.width));
  small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
  return small.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
}

async function makeClip({ sessionId, ownerId }: ClipRequest): Promise<Clip> {
  const store = createFrameStore(ownerId);
  const capture = await store.find(sessionId);
  const keys = await store.frameKeys(sessionId);
  const recorded = await recordedShape(store, sessionId, (image) => createImageBitmap(image));
  if (!capture || !recorded) throw new RenderError('no-frames');
  const { width, height } = videoSize(recorded.shape, recorded.width, recorded.height);

  const outputCount = clipFrameCount(keys.length, capture.intervalMs);
  const encoder = await createEncoder(width, height, outputCount, {
    // An export encodes this again, so it is kept better than it needs to look.
    bitrate: Math.round(bitrateFor(width, height) * 1.5),
    // Often, so that the studio can jump to any point at once.
    keyFrameInterval: 0.5,
  });
  const times: number[] = [];
  const posters: Blob[] = [];
  const middle = Math.floor(outputCount / 2);
  await composeFrames({
    store,
    sessionId,
    keys,
    outputCount,
    width,
    height,
    focus: { x: 0.5, y: 0.5 },
    decode: (image) => createImageBitmap(image),
    draw: (image, crop) => {
      // Taken with the camera turned the other way, so all of it is shown and not a slice.
      if (cropAxis(shapeOf(image.width, image.height), recorded.shape) !== null) {
        const to = fitRect(image.width, image.height, width, height);
        encoder.context.fillStyle = '#000';
        encoder.context.fillRect(0, 0, width, height);
        encoder.context.drawImage(image, to.x, to.y, to.width, to.height);
        return;
      }
      encoder.context.drawImage(
        image,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        width,
        height,
      );
    },
    emit: async (position, capturedAt) => {
      times.push(capturedAt);
      if (position === middle) posters.push(await posterOf(encoder.canvas));
      await encoder.add(position);
    },
  });
  const made = await encoder.finish();
  const [poster] = posters;
  if (!poster) throw new RenderError('failed');
  return { ...made, times, poster, aspectRatio: recorded.shape };
}

async function exportVideo({ clip, edit, extras }: ExportRequest): Promise<RenderedVideo> {
  using input = new Input({ source: new BlobSource(clip), formats: [MP4, WEBM] });
  if (edit.sticker !== 'none') await loadWorkerFonts();
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new RenderError('failed');
  const sourceWidth = await track.getDisplayWidth();
  const sourceHeight = await track.getDisplayHeight();
  const { width, height } = videoSize(edit.aspectRatio, sourceWidth, sourceHeight);
  const crop = cropRect(sourceWidth, sourceHeight, width, height, edit.focus);

  const clipFrames = extras.moments.length;
  const outputCount = editedFrameCount(clipFrames, edit);
  const shown = Array.from({ length: outputCount }, (_, output) =>
    clipFrameAt(output, clipFrames, edit),
  );
  const encoder = await createEncoder(width, height, outputCount, {
    bitrate: bitrateFor(width, height),
    keyFrameInterval: 2,
  });
  // The middle of each frame, so that rounding can't pick the one before.
  const samples = new VideoSampleSink(track).samplesAtTimestamps(
    shown.map((frame) => (frame + 0.5) / videoFps),
  );
  let position = 0;
  for await (const sample of samples) {
    if (!sample) throw new RenderError('failed');
    try {
      sample.draw(encoder.context, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    } finally {
      sample.close();
    }
    drawExtras(encoder.context, width, height, edit, extras, shown[position] ?? 0);
    await encoder.add(position);
    position += 1;
  }
  return await encoder.finish();
}

async function run(message: ToRenderWorker): Promise<FromRenderWorker> {
  return message.type === 'clip'
    ? { type: 'clip', result: await makeClip(message.request) }
    : { type: 'export', result: await exportVideo(message.request) };
}

scope.onmessage = ({ data }) => {
  run(data).then(scope.postMessage.bind(scope), (error: unknown) => {
    // Only the kind: an error's text could carry something that shouldn't be logged.
    const problem = error instanceof RenderError ? error.problem : 'failed';
    scope.postMessage({ type: 'failed', problem });
  });
};
