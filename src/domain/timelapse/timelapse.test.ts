import { describe, expect, it } from 'vitest';
import {
  clipFrameCount,
  commonShape,
  cropAxis,
  cropRect,
  fileName,
  fitRect,
  shapeOf,
  sourceIndex,
  videoSize,
} from './timelapse';

describe('the length of the base clip', () => {
  it('is the recorded time at 30x', () => {
    // Ten minutes of frames a second apart is 20 seconds.
    expect(clipFrameCount(600, 1000)).toBe(600);
    // The same time after thinning has doubled the interval.
    expect(clipFrameCount(300, 2000)).toBe(600);
  });

  it('is at most half a minute', () => {
    expect(clipFrameCount(3000, 4000)).toBe(900);
  });

  it('is slower for a short session, without lingering on a frame', () => {
    expect(clipFrameCount(120, 1000)).toBe(300);
    expect(clipFrameCount(12, 1000)).toBe(60);
    expect(clipFrameCount(0, 1000)).toBe(0);
  });
});

describe('choosing frames', () => {
  const chosen = (outputs: number, frames: number) =>
    Array.from({ length: outputs }, (_, index) => sourceIndex(index, outputs, frames));

  it('spreads them evenly, in order', () => {
    expect(chosen(5, 10)).toEqual([0, 2, 4, 6, 8]);
  });

  it('holds frames when there are too few', () => {
    expect(chosen(6, 3)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('the shape of a video', () => {
  it('matches the camera up to 1080p', () => {
    expect(videoSize('16:9', 1920, 1080)).toEqual({ width: 1920, height: 1080 });
    expect(videoSize('9:16', 1920, 1080)).toEqual({ width: 1080, height: 1920 });
    expect(videoSize('1:1', 1280, 720)).toEqual({ width: 720, height: 720 });
    expect(videoSize('16:9', 3840, 2160)).toEqual({ width: 1920, height: 1080 });
  });

  it('is the one it was recorded in, or the nearest to it', () => {
    expect(shapeOf(1920, 1080)).toBe('16:9');
    expect(shapeOf(1080, 1920)).toBe('9:16');
    expect(shapeOf(720, 720)).toBe('1:1');
    // A 4:3 camera, either way up.
    expect(shapeOf(1440, 1080)).toBe('16:9');
    expect(shapeOf(1080, 1440)).toBe('9:16');
  });

  it('is what most frames have, if the camera was turned', () => {
    const upright = { width: 1080, height: 1920 };
    const wide = { width: 1920, height: 1080 };
    expect(commonShape([wide, upright, upright])).toBe('9:16');
    expect(commonShape([upright, wide])).toBe('9:16');
    expect(commonShape([])).toBe('16:9');
  });

  it('says which way another shape is cut from it', () => {
    expect(cropAxis('16:9', '9:16')).toBe('x');
    expect(cropAxis('9:16', '16:9')).toBe('y');
    expect(cropAxis('9:16', '1:1')).toBe('y');
    expect(cropAxis('1:1', '1:1')).toBeNull();
  });

  it('fits the whole of a turned frame', () => {
    const { x, y, width, height } = fitRect(1920, 1080, 1080, 1920);
    expect([x, width, height]).toEqual([0, 1080, 607.5]);
    expect(y).toBeCloseTo(656.25);
  });

  it('crops the sides for a tall video, where asked', () => {
    const middle = cropRect(1920, 1080, 1080, 1920, { x: 0.5, y: 0.5 });
    expect(middle.width).toBeCloseTo(607.5);
    expect(middle.x).toBeCloseTo(656.25);
    expect(cropRect(1920, 1080, 1080, 1920, { x: 0, y: 0.5 }).x).toBe(0);
    expect(cropRect(1920, 1080, 1920, 1080, { x: 1, y: 1 })).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
    });
  });
});

it('names a download by date and shape only', () => {
  expect(fileName('2026-12-24', '9:16', 'video/mp4')).toBe('intent-2026-12-24-9x16.mp4');
  expect(fileName('2026-12-24', '1:1', 'video/webm')).toBe('intent-2026-12-24-1x1.webm');
});
