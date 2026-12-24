import { expect, it, vi } from 'vitest';
import type { Capture } from '../storage/frame-store';
import { captureFrames } from './capture-loop';

const frameAt = (ms: number) => ({ timestamp: ms * 1000, close: vi.fn() });

function run(times: readonly number[], add: (at: number) => Promise<Capture>) {
  const frames = times.map(frameAt);
  const stream = new ReadableStream<(typeof frames)[number]>({
    start(controller) {
      for (const frame of frames) controller.enqueue(frame);
      controller.close();
    },
  });
  const saved: number[] = [];
  let clock = 0;
  const done = captureFrames({
    reader: stream.getReader(),
    encode: (frame) => Promise.resolve(new Blob([String(frame.timestamp / 1000)])),
    store: {
      add: async (_, image, at) => {
        saved.push(Number(await image.text()));
        return add(at);
      },
    },
    sessionId: 'session',
    intervalMs: 1000,
    now: () => (clock += 1),
    onSaved: () => undefined,
  });
  return { done, frames, saved };
}

const capture = (intervalMs: number) => ({ intervalMs }) as Capture;

it('saves one frame each interval and closes every frame', async () => {
  const { done, frames, saved } = run([0, 500, 1000, 1500, 2000], () =>
    Promise.resolve(capture(1000)),
  );
  await done;

  expect(saved).toEqual([0, 1000, 2000]);
  for (const frame of frames) expect(frame.close).toHaveBeenCalledOnce();
});

it('takes frames further apart once the store has thinned them', async () => {
  const { done, saved } = run([0, 1000, 2000, 3000, 4000, 5000], () =>
    Promise.resolve(capture(2000)),
  );
  await done;

  expect(saved).toEqual([0, 1000, 3000, 5000]);
});

it('closes the frame and stops when a frame cannot be saved', async () => {
  const { done, frames } = run([0, 1000], () => Promise.reject(new Error('full')));

  await expect(done).rejects.toThrow('full');
  expect(frames[0]?.close).toHaveBeenCalledOnce();
});
