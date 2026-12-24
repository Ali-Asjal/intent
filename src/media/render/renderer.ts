import type { Clock } from '@/domain/schedule/blocks';
import type { Edit, Moment, StickerWords } from '@/domain/timelapse/edit';
import type { AspectRatio } from '@/domain/timelapse/timelapse';

/** Everything an edit can draw on a clip, already worked out from the session. */
export type Extras = {
  words: StickerWords;
  /** What the clocks said at each frame of the clip. */
  moments: readonly Moment[];
  totalMs: number;
  clock: Clock;
};

export type ClipRequest = { sessionId: string; ownerId: string };
export type ExportRequest = { clip: Blob; edit: Edit; extras: Extras };

export type RenderedVideo = {
  video: Blob;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  mimeType: string;
};

/** A session's unedited video, which every edit starts from. */
export type Clip = RenderedVideo & {
  /** When each of its frames was taken, so that timers can be drawn without the raw frames. */
  times: number[];
  poster: Blob;
  /** The one it was recorded in. */
  aspectRatio: AspectRatio;
};

export type RenderProblem = 'no-frames' | 'unsupported' | 'storage-full' | 'failed';

export class RenderError extends Error {
  override name = 'RenderError';
  constructor(readonly problem: RenderProblem) {
    super(problem);
  }
}

export type RenderOptions = { onProgress?: (done: number) => void; signal?: AbortSignal };

/**
 * Makes videos. A desktop app would use native FFmpeg. `onProgress` is given a share from 0 to 1.
 * Aborting rejects with an `AbortError`.
 */
export interface TimelapseRenderer {
  /** The shape a session was recorded in, or `null` if its frames are gone. */
  recordedShape: (request: ClipRequest) => Promise<AspectRatio | null>;
  /** Makes the unedited clip from a session's saved frames. */
  makeClip: (request: ClipRequest, options?: RenderOptions) => Promise<Clip>;
  /** Makes the file to download from a clip and its edits. */
  exportVideo: (request: ExportRequest, options?: RenderOptions) => Promise<RenderedVideo>;
}
