import { describe, expect, it } from 'vitest';
import { timeByGoal } from './summary';
import { activeMs, activeMsBetween, formatDuration, formatTimer } from './time';

const segments = [
  { startedAt: 1000, endedAt: 4000 },
  { startedAt: 10_000, endedAt: null },
];

describe('active time', () => {
  it('adds up the segments, counting a running one up to now', () => {
    expect(activeMs(segments, 12_500)).toBe(5500);
  });

  it('counts only the part inside the range', () => {
    expect(activeMsBetween(segments, 3000, 11_000, 20_000)).toBe(2000);
    expect(activeMsBetween(segments, 5000, 9000, 20_000)).toBe(0);
  });

  it('is never negative when the clock is behind a start', () => {
    expect(activeMs(segments, 9000)).toBe(3000);
  });

  it('formats a running timer', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(249_999)).toBe('04:09');
    expect(formatTimer(3_849_000)).toBe('1:04:09');
    expect(formatTimer(-5)).toBe('00:00');
  });

  it('formats totals in whole minutes', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(formatDuration(59_000)).toBe('<1m');
    expect(formatDuration(45 * 60_000)).toBe('45m');
    expect(formatDuration(120 * 60_000)).toBe('2h');
    expect(formatDuration(125 * 60_000)).toBe('2h 5m');
  });
});

describe('time by goal', () => {
  it('totals each goal, the most first, keeping unlinked time apart', () => {
    expect(
      timeByGoal([
        { goalId: 'a', ms: 10 },
        { goalId: null, ms: 40 },
        { goalId: 'a', ms: 15 },
      ]),
    ).toEqual([
      { goalId: null, ms: 40 },
      { goalId: 'a', ms: 25 },
    ]);
  });
});
