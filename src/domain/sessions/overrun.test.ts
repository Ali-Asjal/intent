import { describe, expect, it } from 'vitest';
import { needsCheck, plannedEnd } from './overrun';

const minute = 60_000;
const running = [{ startedAt: 0, endedAt: null }];

describe('a session that may have been forgotten', () => {
  it('is asked about half an hour past its plan', () => {
    expect(needsCheck(running, 60, 89 * minute)).toBe(false);
    expect(needsCheck(running, 60, 90 * minute)).toBe(true);
  });

  it('is asked about after four hours when it has no plan', () => {
    expect(needsCheck(running, null, 239 * minute)).toBe(false);
    expect(needsCheck(running, null, 240 * minute)).toBe(true);
  });

  it('counts time worked, not time paused', () => {
    const segments = [
      { startedAt: 0, endedAt: 30 * minute },
      { startedAt: 300 * minute, endedAt: null },
    ];
    expect(needsCheck(segments, 60, 330 * minute)).toBe(false);
    expect(plannedEnd(segments, 60)).toBe(330 * minute);
  });

  it('is left alone while paused, when no time is counting', () => {
    expect(needsCheck([{ startedAt: 0, endedAt: 500 * minute }], 60, 900 * minute)).toBe(false);
  });

  it('has no planned end if the plan was already met before the last pause', () => {
    const segments = [
      { startedAt: 0, endedAt: 70 * minute },
      { startedAt: 80 * minute, endedAt: null },
    ];
    expect(plannedEnd(segments, 60)).toBeNull();
    expect(plannedEnd(running, null)).toBeNull();
  });
});
