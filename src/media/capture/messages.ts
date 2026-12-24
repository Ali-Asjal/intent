import type { Capture } from '../storage/frame-store';
import type { EndReason } from './frame-source';

export type ToWorker =
  | {
      type: 'start';
      sessionId: string;
      ownerId: string;
      intervalMs: number;
      frames: ReadableStream<VideoFrame>;
    }
  | { type: 'stop' };

export type FromWorker =
  | { type: 'saved'; capture: Capture }
  /** The last thing it says. No reason means the stream ended or it was asked to stop. */
  | { type: 'done'; reason?: EndReason };
