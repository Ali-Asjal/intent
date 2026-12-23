import { describe, expect, it } from 'vitest';
import { groupHorizon } from './horizon';

const item = (date: string, startMinute: number | null = null, title = date) => ({
  date,
  startMinute,
  title,
});

const titles = (today: string, items: ReturnType<typeof item>[]) => {
  const horizon = groupHorizon(items, today);
  return Object.fromEntries(
    Object.entries(horizon).map(([group, found]) => [
      group,
      found.map((one: { title: string }) => one.title),
    ]),
  );
};

describe('groupHorizon', () => {
  // 22 December 2026 is a Tuesday, so the week ends on the 27th.
  it('splits the days ahead at tomorrow and at Sunday', () => {
    const items = ['2026-12-28', '2026-12-27', '2026-12-24', '2026-12-23', '2027-03-01'].map(
      (date) => item(date),
    );

    expect(titles('2026-12-22', items)).toEqual({
      tomorrow: ['2026-12-23'],
      thisWeek: ['2026-12-24', '2026-12-27'],
      later: ['2026-12-28', '2027-03-01'],
    });
  });

  it('leaves out today and the past', () => {
    expect(titles('2026-12-22', [item('2026-12-22'), item('2026-12-01')])).toEqual({
      tomorrow: [],
      thisWeek: [],
      later: [],
    });
  });

  it('keeps tomorrow on a Sunday, even though it starts the next week', () => {
    expect(titles('2026-12-27', [item('2026-12-28'), item('2026-12-29')])).toEqual({
      tomorrow: ['2026-12-28'],
      thisWeek: [],
      later: ['2026-12-29'],
    });
  });

  it('orders a day by time, with all-day items first', () => {
    const items = [
      item('2026-12-23', 900, 'afternoon'),
      item('2026-12-23', null, 'due'),
      item('2026-12-23', 540, 'morning'),
    ];

    expect(titles('2026-12-22', items).tomorrow).toEqual(['due', 'morning', 'afternoon']);
  });
});
