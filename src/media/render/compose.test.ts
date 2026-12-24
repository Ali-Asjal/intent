import { describe, expect, it } from 'vitest';
import { composeFrames } from './compose';

function setup(keys: number[], outputCount: number, missing: number[] = []) {
  const read: number[] = [];
  const emitted: number[] = [];
  const times: number[] = [];
  let open = 0;
  let most = 0;
  const run = composeFrames({
    store: {
      frame: (sessionId, seq) => {
        read.push(seq);
        return Promise.resolve(
          missing.includes(seq)
            ? null
            : { sessionId, seq, capturedAt: seq, image: new Blob(['x']) },
        );
      },
    },
    sessionId: 'session',
    keys,
    outputCount,
    width: 100,
    height: 100,
    focus: { x: 0.5, y: 0.5 },
    decode: () => {
      open += 1;
      most = Math.max(most, open);
      return Promise.resolve({ width: 200, height: 100, close: () => (open -= 1) });
    },
    draw: () => {},
    emit: (position, capturedAt) => {
      emitted.push(position);
      times.push(capturedAt);
      return Promise.resolve();
    },
  });
  return { run, read, emitted, times, state: () => ({ open, most }) };
}

describe('composing a video', () => {
  it('reads each frame once, in order, holding one at a time', async () => {
    const { run, read, emitted, times, state } = setup([0, 2, 4], 6);
    await run;

    expect(read).toEqual([0, 2, 4]);
    expect(emitted).toEqual([0, 1, 2, 3, 4, 5]);
    expect(times).toEqual([0, 0, 2, 2, 4, 4]);
    expect(state()).toEqual({ open: 0, most: 1 });
  });

  it('skips frames it has no room for', async () => {
    const { run, read } = setup([0, 1, 2, 3, 4, 5], 2);
    await run;

    expect(read).toEqual([0, 3]);
  });

  it('stops, letting go of everything, if a frame has gone', async () => {
    const { run, state } = setup([0, 1], 2, [1]);

    await expect(run).rejects.toThrow('no-frames');
    expect(state().open).toBe(0);
  });
});
