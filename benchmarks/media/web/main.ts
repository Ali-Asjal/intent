// The runner calls these through the DevTools protocol.
import { recover, startCapture } from './capture.ts';
import { render } from './render.ts';
import type { CaptureOptions } from './protocol.ts';

let stop: (() => Promise<void>) | undefined;

const benchmark = {
  async start(run: string, options: CaptureOptions) {
    stop = await startCapture(run, options);
  },
  async stop() {
    await stop?.();
  },
  recover,
  render,
};

export type Benchmark = typeof benchmark;

Object.assign(window, { benchmark });
