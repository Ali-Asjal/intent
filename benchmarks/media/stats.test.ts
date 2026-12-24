import { describe, expect, it } from 'vitest';
import { growthPerHour, summariseCapture, type Sample } from './stats.ts';

const sample = (slot: number, savedAt = slot * 1000): Sample => ({
  slot,
  timestampMs: slot * 1000,
  savedAt,
  bytes: 2048,
});

describe('summariseCapture', () => {
  it('counts every slot of a steady run', () => {
    const summary = summariseCapture(
      [0, 1, 2, 3].map((slot) => sample(slot)),
      3000,
    );
    expect(summary).toMatchObject({ expected: 4, captured: 4, completeness: 1, averageFrameKB: 2 });
  });

  it('counts frames that stopped arriving as missing', () => {
    const summary = summariseCapture([sample(0), sample(1)], 9000);
    expect(summary.completeness).toBe(0.2);
  });

  it('reports the longest gap on both clocks', () => {
    const summary = summariseCapture([sample(0), sample(1), sample(2, 60_000)], 60_000);
    expect(summary.longestTimestampGapS).toBe(1);
    expect(summary.longestWallGapS).toBe(59);
  });

  it('handles a run with no frames', () => {
    expect(summariseCapture([], 5000)).toMatchObject({ captured: 0, averageFrameKB: 0 });
  });
});

describe('growthPerHour', () => {
  it('finds a steady rise', () => {
    const readings = [0, 1, 2].map((hour) => ({ atMs: hour * 3_600_000, value: 100 + hour * 5 }));
    expect(growthPerHour(readings)).toBeCloseTo(5);
  });

  it('is zero without two readings', () => {
    expect(growthPerHour([{ atMs: 0, value: 1 }])).toBe(0);
  });
});
