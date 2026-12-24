import { describe, expect, it } from 'vitest';
import type { Block } from '@/contracts/blocks';
import { emptyValues } from './block-form';
import { predictEdit, predictNew, predictRemoval, predictToggle, type Prediction } from './predict';

// 22 December 2026 is a Tuesday.
const range = { from: '2026-12-21', to: '2027-01-10' };
const options = { nextId: 'next', goalColorOf: () => 'teal' as const };

const once: Block = {
  id: 'a',
  seriesId: null,
  occurrenceDate: null,
  title: 'Write',
  notes: null,
  kind: 'EVENT',
  date: '2026-12-22',
  endDate: null,
  startMinute: 540,
  durationMin: 60,
  isImportant: false,
  completed: false,
  completedAt: null,
  weekdays: [],
  goalId: null,
  milestoneId: null,
  color: null,
  goalColor: null,
};
const day = (date: string, changes: Partial<Block> = {}): Block => ({
  ...once,
  id: 's',
  seriesId: 's',
  occurrenceDate: date,
  date,
  weekdays: [2],
  ...changes,
});
const series = [day('2026-12-22'), day('2026-12-29'), day('2027-01-05')];

/** Applied twice, which must change nothing more. */
function twice(predict: Prediction, blocks: Block[]) {
  const result = predict(blocks, range);
  expect(predict(result, range)).toEqual(result);
  return result;
}
const summary = (blocks: Block[]) =>
  blocks
    .map((block) => `${block.date} ${String(block.startMinute)} ${String(block.seriesId)}`)
    .sort();

describe('a new block', () => {
  it('appears on its day, and only where that day is shown', () => {
    const values = { ...emptyValues('2026-12-23', 600, 30), title: ' Call ' };
    const predict = predictNew(values, { id: 'n', milestoneId: null }, null);
    expect(twice(predict, [once])).toMatchObject([{ id: 'a' }, { id: 'n', title: 'Call' }]);
    expect(predict([], { from: '2027-02-01', to: '2027-02-28' })).toEqual([]);
  });

  it('appears on every day it repeats', () => {
    const values = { ...emptyValues('2026-12-22', 600, 30), repeat: 'weekly' as const };
    const predict = predictNew(values, { id: 'n', milestoneId: null }, null);
    expect(twice(predict, []).map((block) => block.occurrenceDate)).toEqual([
      '2026-12-22',
      '2026-12-29',
      '2027-01-05',
    ]);
  });
});

describe('a change', () => {
  it('to one block moves it, out of view if need be', () => {
    const move = predictEdit(once, { date: '2026-12-24' }, 'day', options);
    expect(twice(move, [once])).toMatchObject([{ id: 'a', date: '2026-12-24' }]);
    // Shown in a month that didn't have it.
    expect(move([], range)).toMatchObject([{ date: '2026-12-24' }]);
    expect(move([once], { from: '2026-12-21', to: '2026-12-22' })).toEqual([]);
  });

  it('builds on an earlier one', () => {
    const [first] = predictEdit(once, { title: 'New' }, 'day', options)([once], range);
    const then = predictEdit(once, { startMinute: 600, durationMin: 60 }, 'day', options);
    expect(then(first ? [first] : [], range)).toMatchObject([{ title: 'New', startMinute: 600 }]);
  });

  it('keeps the length of several days, and drops it with a time', () => {
    const trip = { ...once, startMinute: null, durationMin: null, endDate: '2026-12-24' };
    const move = predictEdit(trip, { date: '2026-12-28' }, 'day', options);
    expect(twice(move, [trip])).toMatchObject([{ date: '2026-12-28', endDate: '2026-12-30' }]);
    const time = predictEdit(trip, { startMinute: 540, durationMin: 60 }, 'day', options);
    expect(time([trip], range)).toMatchObject([{ endDate: null }]);
  });

  it('takes the colour of a new goal', () => {
    const change = predictEdit(once, { goalId: 'g' }, 'day', options);
    expect(change([once], range)).toMatchObject([{ goalId: 'g', goalColor: 'teal' }]);
  });

  it('to one day of a repeat leaves the others', () => {
    const change = predictEdit(day('2026-12-29'), { date: '2026-12-30' }, 'day', options);
    expect(summary(twice(change, series))).toEqual([
      '2026-12-22 540 s',
      '2026-12-30 540 s',
      '2027-01-05 540 s',
    ]);
  });

  it('to following days starts a new series and keeps days changed on their own', () => {
    const own = day('2027-01-05', { id: 'own', startMinute: 700 });
    const change = predictEdit(
      day('2026-12-29'),
      { date: '2026-12-30', startMinute: 600, durationMin: 60 },
      'future',
      options,
    );
    expect(summary(twice(change, [...series.slice(0, 2), own]))).toEqual([
      '2026-12-22 540 s',
      '2026-12-30 600 next',
      '2027-01-05 700 next',
    ]);
  });

  it('to every day moves them all, except one moved on its own', () => {
    const own = day('2026-12-22', { id: 'own', date: '2026-12-21' });
    const change = predictEdit(day('2026-12-29'), { date: '2026-12-30' }, 'all', options);
    expect(summary(twice(change, [own, ...series.slice(1)]))).toEqual([
      '2026-12-21 540 s',
      '2026-12-30 540 s',
      '2027-01-06 540 s',
    ]);
  });
});

describe('ticking and removing', () => {
  it('ticks every block of the milestone', () => {
    const task = { ...once, kind: 'TASK' as const, milestoneId: 'm' };
    const at = '2026-12-22T10:00:00.000Z';
    const result = twice(predictToggle(task, at), [task, { ...task, id: 'b' }, once]);
    expect(result.map((block) => block.completedAt)).toEqual([at, at, null]);
  });

  it('removes one day, following days or all', () => {
    const from = day('2026-12-29');
    const left = (scope: 'day' | 'future' | 'all') =>
      twice(predictRemoval(from, scope), [once, ...series]).length;
    expect([left('day'), left('future'), left('all')]).toEqual([3, 2, 1]);
    expect(twice(predictRemoval(once, 'day'), [once, ...series])).toHaveLength(3);
  });
});
