import { describe, expect, it } from 'vitest';
import { defaultPomodoro } from './pomodoro';
import { readTimer, shownMs, toTimerMode } from './timer';

const minute = 60_000;
const running = [{ startedAt: 0, endedAt: null }];
const planned = { pomodoro: null, plannedMinutes: 30 };

describe('readTimer', () => {
  it('counts up on a stopwatch, whatever was planned', () => {
    expect(readTimer({ ...planned, timerMode: 'STOPWATCH' }, running, 10 * minute)).toEqual({
      ms: 10 * minute,
      kind: 'worked',
      phase: null,
    });
  });

  it('counts down, then says how far over it is', () => {
    const session = { ...planned, timerMode: 'COUNTDOWN' } as const;
    expect(readTimer(session, running, 10 * minute)).toMatchObject({
      ms: 20 * minute,
      kind: 'left',
    });
    expect(readTimer(session, running, 32 * minute)).toMatchObject({
      ms: 2 * minute,
      kind: 'over',
    });
  });

  it('counts up without a length to count down from', () => {
    const session = { timerMode: 'COUNTDOWN', pomodoro: null, plannedMinutes: null } as const;
    expect(readTimer(session, running, minute).kind).toBe('worked');
  });

  it('counts each part of a pomodoro down', () => {
    const session = {
      timerMode: 'POMODORO',
      pomodoro: defaultPomodoro,
      plannedMinutes: null,
    } as const;
    expect(readTimer(session, running, 10 * minute)).toMatchObject({
      ms: 15 * minute,
      kind: 'left',
      phase: { name: 'focus', round: 1 },
    });
    const resting = [{ startedAt: 0, endedAt: 25 * minute }];
    expect(readTimer(session, resting, 31 * minute)).toMatchObject({
      ms: minute,
      kind: 'over',
      phase: { name: 'break' },
    });
  });
});

it('shows time left rounded up and other times as they are', () => {
  expect(shownMs({ ms: 59_100, kind: 'left' })).toBe(60_000);
  expect(shownMs({ ms: 59_100, kind: 'worked' })).toBe(59_100);
});

it('reads an unknown way of timing as a stopwatch', () => {
  expect(toTimerMode('COUNTDOWN')).toBe('COUNTDOWN');
  expect(toTimerMode('')).toBe('STOPWATCH');
});
