import { describe, expect, it } from 'vitest';
import { agendaOf } from './agenda';
import type { PlannedBlock } from './outcome';

const now = { date: '2026-12-23', minute: 12 * 60 };
const block = (hour: number | null, changes: Partial<PlannedBlock> = {}): PlannedBlock => ({
  kind: 'DEEP_WORK',
  date: now.date,
  startMinute: hour === null ? null : hour * 60,
  durationMin: hour === null ? null : 60,
  completed: false,
  ...changes,
});

describe('what to do now', () => {
  it('is nothing when nothing is planned, or it is all over', () => {
    expect(agendaOf([], now)).toBeNull();
    // The second ends now.
    expect(agendaOf([block(9), block(11)], now)).toBeNull();
  });

  it('is the block that is on, with the one after it', () => {
    const [past, current, after, evening] = [block(9), block(11.5), block(14), block(20)];
    expect(agendaOf([evening, after, current, past], now)).toEqual({
      state: 'now',
      block: current,
      then: after,
    });
  });

  it('starts a block on the minute', () => {
    expect(agendaOf([block(12)], now)?.state).toBe('now');
    expect(agendaOf([block(12, { startMinute: 721 })], now)?.state).toBe('next');
  });

  it('is the next block when none is on', () => {
    const [first, second] = [block(14), block(16)];
    expect(agendaOf([second, first], now)).toEqual({ state: 'next', block: first, then: second });
    expect(agendaOf([first], now)?.then).toBeNull();
  });

  it('puts work before an event at the same time, then what began last', () => {
    const work = block(11, { durationMin: 180 });
    const event = block(11.5, { kind: 'EVENT' });
    const later = block(11.75);
    expect(agendaOf([work, event], now)?.block).toBe(work);
    expect(agendaOf([later, work, event], now)?.block).toBe(later);
    expect(agendaOf([event], now)?.block).toBe(event);
  });

  it('skips finished tasks', () => {
    const task = block(14, { kind: 'TASK' });
    const done = { completed: true };
    expect(agendaOf([block(12, { kind: 'TASK', ...done }), task], now)?.block).toBe(task);
    expect(agendaOf([block(null, { kind: 'TASK', ...done })], now)).toBeNull();
  });

  it('leaves whole days until nothing has a time, with work before events', () => {
    const holiday = block(null, { kind: 'EVENT', date: '2026-12-20' });
    const task = block(null, { kind: 'TASK' });
    const evening = block(20);
    expect(agendaOf([holiday, task, evening], now)).toEqual({
      state: 'next',
      block: evening,
      then: task,
    });
    expect(agendaOf([holiday, task], now)).toEqual({ state: 'anytime', block: task, then: null });
    expect(agendaOf([holiday], now)?.block).toBe(holiday);
  });
});
