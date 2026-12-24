import type { Sample } from '../stats.ts';

export type CaptureMethod = 'frames' | 'recorder';
export type RenderEngine = 'webcodecs' | 'ffmpeg-st' | 'ffmpeg-mt';

export interface CaptureOptions {
  method: CaptureMethod;
  width: number;
  height: number;
  frameRate: number;
}

/** A piece of a MediaRecorder file, once it is on disk. */
export interface Chunk {
  index: number;
  savedAt: number;
  bytes: number;
}

export type Progress = { visibility: DocumentVisibilityState; at: number } & (
  | { kind: 'start'; settings: MediaTrackSettings }
  | { kind: 'sample'; sample: Sample }
  | { kind: 'chunk'; chunk: Chunk }
  | { kind: 'error'; message: string }
);

export interface RenderOptions {
  engine: RenderEngine;
  width: number;
  height: number;
  frames: number;
  fps: number;
  bitrate: number;
}

export interface RenderResult {
  seconds: number;
  /** Time to start the engine, which a user pays once. */
  loadSeconds: number;
  bytes: number;
  averageSourceKB: number;
}
