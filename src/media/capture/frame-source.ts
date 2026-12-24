import type { Capture } from '../storage/frame-store';

/** Why the camera could not be turned on. */
export type StartProblem =
  'unsupported' | 'denied' | 'no-camera' | 'camera-busy' | 'no-space' | 'elsewhere' | 'failed';

/** Why recording stopped without being asked to. */
export type EndReason = 'disconnected' | 'storage-full' | 'failed';

export class CaptureError extends Error {
  constructor(readonly problem: StartProblem) {
    super(problem);
    this.name = 'CaptureError';
  }
}

export interface SourceEvents {
  onFrame: (capture: Capture) => void;
  onEnd: (reason: EndReason) => void;
}

export interface RunningSource {
  /** What the camera sees, for showing to the person in front of it. */
  stream: MediaStream;
  /** Turns the camera off, once any frame being saved is on disk. */
  stop: () => Promise<void>;
}

export interface FrameSource {
  /** Turns the camera on and saves frames until stopped. Throws a `CaptureError`. */
  start: (sessionId: string, events: SourceEvents) => Promise<RunningSource>;
  /** Whether another tab is recording. */
  isBusy: () => Promise<boolean>;
}
