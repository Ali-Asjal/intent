import { describe, expect, it } from 'vitest';
import {
  bytesNeeded,
  createSampler,
  frameBytes,
  frameCeiling,
  gapBefore,
  recoveryEnd,
  thinned,
} from './capture';

const kept = (sampler: ReturnType<typeof createSampler>, times: readonly number[]) =>
  times.filter((time) => sampler.take(time));

describe('sampling', () => {
  it('keeps the first frame, then one in each interval', () => {
    const times = [0, 50, 990, 1000, 1010, 1999, 2030, 3000];

    expect(kept(createSampler(1000), times)).toEqual([0, 1000, 2030, 3000]);
  });

  it('does not drift when frames arrive late', () => {
    expect(kept(createSampler(1000), [0, 1040, 2000, 3040, 4000])).toEqual([
      0, 1040, 2000, 3040, 4000,
    ]);
  });

  it('keeps one frame after a long stop, not one for each interval missed', () => {
    expect(kept(createSampler(1000), [0, 60_500, 60_600, 61_000])).toEqual([0, 60_500, 61_000]);
  });

  it('spaces frames evenly across a change of interval', () => {
    const sampler = createSampler(1000);
    // Four are saved, then thinned to the ones at 0 and 2000.
    kept(sampler, [0, 1000, 2000, 3000]);
    sampler.setInterval(2000);

    expect(kept(sampler, [3500, 4000, 5000, 6000])).toEqual([4000, 6000]);
  });
});

it('removes every second frame, keeping the first', () => {
  expect(thinned([0, 1, 2, 3, 4, 5])).toEqual([1, 3, 5]);
});

it('notices a gap only when frames are well overdue', () => {
  expect(gapBefore(1000, 6000, 1000)).toBeNull();
  expect(gapBefore(1000, 6001, 1000)).toEqual({ from: 1000, to: 6001 });
  expect(gapBefore(0, 16_000, 8000)).toBeNull();
  expect(gapBefore(0, 21_000, 8000)).toEqual({ from: 0, to: 21_000 });
});

it('asks for room for the frames still to come, and never for none', () => {
  expect(bytesNeeded(0)).toBe(frameCeiling * frameBytes);
  expect(bytesNeeded(frameCeiling - 1)).toBe(300 * frameBytes);
});

describe('the end of an interrupted session', () => {
  const running = [{ startedAt: 1000, endedAt: null }];

  it('is its last frame', () => {
    expect(recoveryEnd(running, 5000, 9000)).toBe(5000);
  });

  it('is never before its last work, or after now', () => {
    expect(recoveryEnd(running, 500, 9000)).toBe(1000);
    expect(recoveryEnd([{ startedAt: 1000, endedAt: 7000 }], 5000, 9000)).toBe(7000);
    expect(recoveryEnd(running, 12_000, 9000)).toBe(9000);
  });
});
