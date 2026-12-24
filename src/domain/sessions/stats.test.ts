import { describe, expect, it } from 'vitest';
import {
  axisTicks,
  barKeyOf,
  barsOf,
  bestDay,
  bestWeek,
  longestStreak,
  rangeOf,
  slicesOf,
  totalBy,
} from './stats';

const minute = 60_000;
const hour = 60 * minute;
const at = (time: string) => Date.parse(`2026-12-${time}:00Z`);

describe('cutting a session into hours', () => {
  it('cuts at full hours and at midnight, where the work was done', () => {
    const segments = [{ startedAt: at('21T22:30'), endedAt: at('21T23:15') }];
    // An hour ahead in Paris, so the session crosses midnight there.
    expect(slicesOf(segments, 0, 'Europe/Paris')).toEqual([
      { date: '2026-12-21', hour: 23, ms: 30 * minute },
      { date: '2026-12-22', hour: 0, ms: 15 * minute },
    ]);
  });

  it('cuts at the hours of a zone that is off by half an hour', () => {
    const segments = [{ startedAt: at('21T10:00'), endedAt: at('21T11:00') }];
    expect(
      slicesOf(segments, 0, 'Asia/Kolkata').map(({ hour, ms }) => [hour, ms / minute]),
    ).toEqual([
      [15, 30],
      [16, 30],
    ]);
  });

  it('leaves out pauses, and counts a running stretch up to now', () => {
    const segments = [
      { startedAt: at('21T10:00'), endedAt: at('21T10:10') },
      { startedAt: at('21T10:40'), endedAt: null },
    ];
    const slices = slicesOf(segments, at('21T10:45'), 'UTC');
    expect(slices.reduce((sum, { ms }) => sum + ms, 0)).toBe(15 * minute);
  });

  it('loses no time over a clock change', () => {
    const from = Date.parse('2026-10-24T22:00:00Z');
    const slices = slicesOf([{ startedAt: from, endedAt: from + 9 * hour }], 0, 'Europe/Paris');
    expect(slices.reduce((sum, { ms }) => sum + ms, 0)).toBe(9 * hour);
  });
});

describe('what a frame covers', () => {
  const today = '2026-12-24';
  const range = (frame: Parameters<typeof rangeOf>[0], date = today, first = '2026-11-20') =>
    rangeOf(frame, date, first, today);

  it('is whole days, weeks and months', () => {
    expect(range('Day')).toEqual({ from: today, to: today });
    expect(range('Week')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(range('Month', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(range('All time')).toEqual({ from: '2026-11-20', to: today });
  });

  it('has a bar for every hour, day or month in it', () => {
    expect(barsOf('Day', range('Day'))).toHaveLength(24);
    expect(barsOf('Week', range('Week')).map((bar) => bar.key)[6]).toBe('2026-12-27');
    expect(barsOf('Month', range('Month'))).toHaveLength(31);
    // Two months of work, with some before them so that the bars don't stand alone.
    expect(barsOf('All time', range('All time')).map((bar) => bar.key)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(
      barsOf('All time', range('All time', today, '2024-03-01')).map((one) => one.key),
    ).toEqual(['2024', '2025', '2026']);
  });

  it('puts each slice in its bar', () => {
    const slice = { date: '2026-12-21', hour: 9, ms: 1 };
    expect(
      (['hour', 'day', 'month', 'year'] as const).map((unit) => barKeyOf(slice, unit)),
    ).toEqual(['9', '2026-12-21', '2026-12', '2026']);
  });
});

it('marks the side of the graph with round times', () => {
  const minutes = (most: number) => axisTicks(most * minute).map((tick) => tick / minute);
  expect(minutes(0)).toEqual([0, 5]);
  expect(minutes(52)).toEqual([0, 15, 30, 45, 60]);
  expect(minutes(90)).toEqual([0, 30, 60, 90]);
  expect(minutes(130)).toEqual([0, 60, 120, 180]);
  expect(minutes(40 * 60)).toEqual([0, 960, 1920, 2880]);
});

describe('personal bests', () => {
  const slices = [
    { date: '2026-12-20', hour: 9, ms: 50 },
    { date: '2026-12-21', hour: 9, ms: 40 },
    { date: '2026-12-22', hour: 9, ms: 20 },
    { date: '2026-12-22', hour: 10, ms: 25 },
  ];

  it('are the day and the week with the most time', () => {
    expect(bestDay(slices)).toEqual({ date: '2026-12-20', ms: 50 });
    expect(bestWeek(slices)).toEqual({ date: '2026-12-21', ms: 85 });
    expect(bestDay([])).toBeNull();
  });

  it('are the longest run of days, wherever it was', () => {
    expect(longestStreak(new Set(['2026-12-30', '2026-12-31', '2027-01-01', '2026-12-28']))).toBe(
      3,
    );
    expect(longestStreak(new Set())).toBe(0);
  });
});

it('adds up by anything', () => {
  expect(
    totalBy(
      [
        { tag: 'a', ms: 1 },
        { tag: null, ms: 2 },
        { tag: 'a', ms: 3 },
      ],
      ({ tag }) => tag,
    ),
  ).toEqual(
    new Map([
      ['a', 4],
      [null, 2],
    ]),
  );
});
