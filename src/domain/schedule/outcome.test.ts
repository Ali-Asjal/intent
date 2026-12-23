import { describe, expect, it } from 'vitest';
import {
  blockToStart,
  isOnPlan,
  minutesLeft,
  outcomeOf,
  plannedMinutes,
  type PlannedBlock,
} from './outcome';

const now = { date: '2026-12-23', minute: 12 * 60 };
const block = (changes: Partial<PlannedBlock> = {}): PlannedBlock => ({
  kind: 'DEEP_WORK',
  date: '2026-12-23',
  startMinute: 540,
  durationMin: 60,
  completed: false,
  ...changes,
});
const finished = { live: false, ms: 52 * 60_000 };

describe('the outcome of a plan', () => {
  it('is worked once a session on it has finished', () => {
    expect(outcomeOf(block(), [finished, finished], now)).toEqual({
      state: 'worked',
      ms: 104 * 60_000,
    });
    // Even ahead of its time.
    expect(outcomeOf(block({ date: '2026-12-25' }), [finished], now).state).toBe('worked');
  });

  it('is active while a session on it is running', () => {
    expect(outcomeOf(block(), [finished, { live: true, ms: 60_000 }], now)).toEqual({
      state: 'active',
      ms: 53 * 60_000,
    });
  });

  it('is missed once its end has passed without one', () => {
    expect(outcomeOf(block(), [], now).state).toBe('missed');
    expect(outcomeOf(block({ kind: 'TASK' }), [], now).state).toBe('missed');
    expect(outcomeOf(block({ date: '2026-12-22', startMinute: 1380 }), [], now).state).toBe(
      'missed',
    );
    // It ends now.
    expect(outcomeOf(block({ startMinute: 660 }), [], now).state).toBe('missed');
    expect(outcomeOf(block({ startMinute: 661 }), [], now).state).toBe('planned');
  });

  it('is never missed for an event, a whole day or a finished task', () => {
    const past = { date: '2026-12-20' };
    expect(outcomeOf(block({ ...past, kind: 'EVENT' }), [], now).state).toBe('planned');
    expect(outcomeOf(block({ ...past, startMinute: null, durationMin: null }), [], now).state).toBe(
      'planned',
    );
    expect(outcomeOf(block({ ...past, kind: 'TASK', completed: true }), [], now).state).toBe(
      'planned',
    );
  });
});

describe('work drawn on its plan', () => {
  const span = { date: '2026-12-23', startMinute: 545, durationMin: 50 };

  it('is close to it in time', () => {
    expect(isOnPlan(span, block())).toBe(true);
    // Started a little early, or ran over.
    expect(isOnPlan({ ...span, startMinute: 500, durationMin: 20 }, block())).toBe(true);
    expect(isOnPlan({ ...span, startMinute: 780 }, block())).toBe(false);
    expect(isOnPlan({ ...span, date: '2026-12-22' }, block())).toBe(false);
    expect(isOnPlan(span, block({ startMinute: null, durationMin: null }))).toBe(false);
  });
});

describe('the block to start now', () => {
  it('is on from ten minutes before until it ends', () => {
    const next = block({ startMinute: 730 });
    expect(blockToStart([block(), next], now)).toBe(next);
    expect(blockToStart([block({ startMinute: 731 })], now)).toBeNull();
    expect(blockToStart([block({ startMinute: 660 })], now)).toBeNull();
  });

  it('is the latest to begin, and never an event or a finished task', () => {
    const early = block({ startMinute: 600, durationMin: 240 });
    const late = block({ startMinute: 700 });
    expect(blockToStart([late, early], now)).toBe(late);
    expect(
      blockToStart(
        [
          block({ startMinute: 700, kind: 'EVENT' }),
          block({ startMinute: 700, kind: 'TASK', completed: true }),
        ],
        now,
      ),
    ).toBeNull();
  });

  it('has only the time that is left of it', () => {
    expect(minutesLeft(block({ startMinute: 690 }), now)).toBe(30);
    expect(minutesLeft(block({ startMinute: 725 }), now)).toBe(60);
    // Over, or on another day, so all of it.
    expect(minutesLeft(block(), now)).toBe(60);
    expect(minutesLeft(block({ date: '2026-12-24', startMinute: 690 }), now)).toBe(60);
    expect(minutesLeft(block({ startMinute: null, durationMin: null }), now)).toBeNull();
  });
});

describe('planned time', () => {
  it('adds up deep work and tasks, but not events or whole days', () => {
    expect(
      plannedMinutes([
        block(),
        block({ kind: 'TASK', durationMin: 30 }),
        block({ kind: 'EVENT' }),
        block({ startMinute: null, durationMin: null }),
      ]),
    ).toBe(90);
  });
});
