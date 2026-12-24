import { describe, expect, it } from 'vitest';
import {
  defaultPomodoro,
  dueChange,
  phaseOf,
  readPomodoro,
  roundsDone,
  writePomodoro,
} from './pomodoro';

const minute = 60_000;
const at = (minutes: number) => minutes * minute;
/** Pairs of minutes. No second one means still running. */
const segments = (...pairs: [number, number?][]) =>
  pairs.map(([from, to]) => ({ startedAt: at(from), endedAt: to === undefined ? null : at(to) }));

describe('phaseOf', () => {
  it('counts the first round down', () => {
    expect(phaseOf(segments([0]), defaultPomodoro, at(10))).toEqual({
      name: 'focus',
      round: 1,
      leftMs: at(15),
      endsAt: at(25),
    });
  });

  it('leaves an ordinary pause out of the round', () => {
    expect(phaseOf(segments([0, 10]), defaultPomodoro, at(40))).toEqual({
      name: 'focus',
      round: 1,
      leftMs: at(15),
      endsAt: null,
    });
    expect(phaseOf(segments([0, 10], [40]), defaultPomodoro, at(50))).toMatchObject({
      round: 1,
      leftMs: at(5),
      endsAt: at(55),
    });
  });

  it('takes a pause at the end of a round as a break', () => {
    expect(phaseOf(segments([0, 25]), defaultPomodoro, at(27))).toEqual({
      name: 'break',
      round: 1,
      leftMs: at(3),
      startedAt: at(25),
      endsAt: at(30),
    });
    // Closed a moment early or late, because the clocks differ.
    for (const off of [-4000, 600]) {
      const near = [{ startedAt: 0, endedAt: at(25) + off }];
      expect(phaseOf(near, defaultPomodoro, at(26)).name).toBe('break');
    }
  });

  it('begins the break on time even if the round was left running', () => {
    expect(phaseOf(segments([0]), defaultPomodoro, at(28))).toMatchObject({
      name: 'break',
      startedAt: at(25),
      leftMs: at(2),
    });
  });

  it('gives a long break after every fourth round', () => {
    const four = segments([0, 25], [30, 55], [60, 85], [90, 115]);
    expect(phaseOf(four, defaultPomodoro, at(116))).toMatchObject({
      name: 'long-break',
      round: 4,
      leftMs: at(14),
    });
    expect(phaseOf(four.slice(0, 3), defaultPomodoro, at(86)).name).toBe('break');
  });

  it('goes on to the next round when a break is cut short', () => {
    expect(phaseOf(segments([0, 25], [26]), defaultPomodoro, at(27))).toMatchObject({
      name: 'focus',
      round: 2,
      leftMs: at(24),
    });
  });
});

describe('dueChange', () => {
  it('closes a round at its end, however late that is noticed', () => {
    expect(dueChange(segments([0]), defaultPomodoro, at(24))).toBeNull();
    expect(dueChange(segments([0]), defaultPomodoro, at(25))).toEqual({
      action: 'pause',
      at: at(25),
    });
    expect(dueChange(segments([0]), defaultPomodoro, at(500))).toEqual({
      action: 'pause',
      at: at(25),
    });
  });

  it('starts the next round after a break, unless nobody may be there', () => {
    const resting = segments([0, 25]);
    expect(dueChange(resting, defaultPomodoro, at(29))).toBeNull();
    expect(dueChange(resting, defaultPomodoro, at(30))).toEqual({ action: 'resume' });
    expect(dueChange(resting, defaultPomodoro, at(45))).toBeNull();
  });

  it('leaves an ordinary pause alone', () => {
    expect(dueChange(segments([0, 10]), defaultPomodoro, at(300))).toBeNull();
  });
});

it('counts only whole rounds', () => {
  expect(roundsDone(segments([0, 25], [30, 50]), defaultPomodoro, at(60))).toBe(1);
  expect(roundsDone(segments([0, 25], [30, 55]), defaultPomodoro, at(60))).toBe(2);
});

it('keeps rounds as text, and falls back where that is wrong', () => {
  const own = { focusMinutes: 40, breakMinutes: 8, longBreakMinutes: 20, longBreakEvery: 3 };
  expect(readPomodoro(writePomodoro(own))).toEqual(own);
  expect(readPomodoro('')).toEqual(defaultPomodoro);
  expect(readPomodoro('40/0/x/99')).toEqual({ ...defaultPomodoro, focusMinutes: 40 });
});
