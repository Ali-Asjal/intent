import { describe, expect, it } from 'vitest';
import {
  clipFrameAt,
  editedFrameCount,
  editedMs,
  isEdited,
  moveTrim,
  timerFace,
  reshaped,
  uneditedFor,
} from './edit';

const unedited = uneditedFor('16:9');

describe('trimming', () => {
  const whole = unedited.trim;

  it('moves one end and keeps the other', () => {
    expect(moveTrim(whole, 'start', 0.25, 10_000)).toEqual({ start: 0.25, end: 1 });
    expect(moveTrim(whole, 'end', 0.75, 10_000)).toEqual({ start: 0, end: 0.75 });
  });

  it('stays inside the clip and keeps half a second', () => {
    expect(moveTrim(whole, 'start', -1, 10_000).start).toBe(0);
    expect(moveTrim(whole, 'end', 2, 10_000).end).toBe(1);
    expect(moveTrim({ start: 0.5, end: 1 }, 'end', 0, 10_000).end).toBeCloseTo(0.55);
    expect(moveTrim({ start: 0, end: 0.5 }, 'start', 1, 10_000).start).toBeCloseTo(0.45);
  });

  it('leaves a clip shorter than that whole', () => {
    expect(moveTrim(whole, 'start', 0.5, 200)).toEqual(whole);
    expect(moveTrim(whole, 'end', 0.5, 200)).toEqual(whole);
  });
});

describe('the edited video', () => {
  const edit = { ...unedited, trim: { start: 0.2, end: 0.8 } };
  const frames = (chosen: typeof edit, clipFrames: number) =>
    Array.from({ length: editedFrameCount(clipFrames, chosen) }, (_, output) =>
      clipFrameAt(output, clipFrames, chosen),
    );

  it('is the clip itself without edits', () => {
    expect(frames(unedited, 4)).toEqual([0, 1, 2, 3]);
  });

  it('plays only the kept part', () => {
    expect(frames(edit, 10)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(editedMs(300, edit)).toBe(6000);
  });

  it('skips frames when faster and holds them when slower', () => {
    expect(frames({ ...edit, speed: 3 }, 10)).toEqual([2, 5]);
    expect(frames({ ...edit, speed: 0.5 }, 10)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
  });

  it('never leaves the kept part, whatever the speed', () => {
    for (const speed of [0.7, 1.1, 1.9, 2.7]) {
      const shown = frames({ ...edit, speed }, 100);
      expect(Math.min(...shown)).toBe(20);
      expect(Math.max(...shown)).toBeLessThan(80);
    }
  });
});

describe('the timers', () => {
  const hour = 3_600_000;
  const moment = { focusedMs: hour / 4, second: 22 * 3600 + 6 * 60 + 5 };

  it('count down, count up and tell the time', () => {
    expect(timerFace('timer', moment, hour, '24').time).toBe('45:00');
    expect(timerFace('stopwatch', moment, hour, '24').time).toBe('15:00');
    expect(timerFace('clock', moment, hour, '24').time).toBe('22:06:05');
    expect(timerFace('clock', moment, hour, '12')).toMatchObject({ time: '10:06:05', half: 'PM' });
    expect(timerFace('clock', { ...moment, second: 0 }, hour, '12')).toMatchObject({
      time: '12:00:00',
      half: 'AM',
    });
  });

  it('empty the ring as time is spent, and stop at the end', () => {
    expect(timerFace('ring', moment, hour, '24')).toMatchObject({ time: '45:00', left: 0.75 });
    expect(timerFace('ring', { ...moment, focusedMs: 2 * hour }, hour, '24')).toMatchObject({
      time: '00:00',
      left: 0,
    });
  });
});

it('knows when there is something to revert', () => {
  expect(isEdited(unedited, '16:9')).toBe(false);
  // Upright is how it was recorded, so that is no edit.
  expect(isEdited(uneditedFor('9:16'), '9:16')).toBe(false);
  expect(isEdited(unedited, '9:16')).toBe(true);
  expect(isEdited({ ...unedited, trim: { start: 0, end: 1 } }, '16:9')).toBe(false);
  expect(isEdited({ ...unedited, speed: 1.1 }, '16:9')).toBe(true);
  expect(isEdited({ ...unedited, trim: { start: 0.1, end: 1 } }, '16:9')).toBe(true);
});

it('moves an edit to a clip of another shape, keeping a shape that was chosen', () => {
  const edit = { ...unedited, speed: 2, focus: { x: 0, y: 0.5 } };
  expect(reshaped(edit, '16:9', '9:16')).toEqual({ ...uneditedFor('9:16'), speed: 2 });
  expect(reshaped({ ...edit, aspectRatio: '1:1' }, '16:9', '9:16').aspectRatio).toBe('1:1');
});
