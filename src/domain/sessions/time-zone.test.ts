import { describe, expect, it } from 'vitest';
import { clockAt, isTimeZone, timeAt } from './time-zone';

describe('time zones', () => {
  it('knows real ones', () => {
    expect(isTimeZone('Europe/London')).toBe(true);
    expect(isTimeZone('Mars/Base')).toBe(false);
  });

  it('finds the moment a clock shows a time', () => {
    const iso = (zone: string, date: string, minute: number) =>
      new Date(timeAt(date, minute, zone)).toISOString();
    expect(iso('Europe/London', '2026-12-23', 540)).toBe('2026-12-23T09:00:00.000Z');
    expect(iso('America/New_York', '2026-12-23', 540)).toBe('2026-12-23T14:00:00.000Z');
    expect(iso('Pacific/Auckland', '2026-12-23', 540)).toBe('2026-12-22T20:00:00.000Z');
    // Later on the day the clocks go forward.
    expect(iso('Europe/London', '2026-03-29', 540)).toBe('2026-03-29T08:00:00.000Z');
    const time = timeAt('2026-10-25', 600, 'Europe/London');
    expect(clockAt(time, 'Europe/London')).toEqual({ date: '2026-10-25', minute: 600 });
  });
});
