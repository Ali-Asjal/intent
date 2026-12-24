import type { Clip, ClipRequest, ExportRequest, RenderedVideo, RenderProblem } from './renderer';

export type ToRenderWorker =
  { type: 'clip'; request: ClipRequest } | { type: 'export'; request: ExportRequest };

export type FromRenderWorker =
  | { type: 'progress'; done: number }
  | { type: 'clip'; result: Clip }
  | { type: 'export'; result: RenderedVideo }
  | { type: 'failed'; problem: RenderProblem };
