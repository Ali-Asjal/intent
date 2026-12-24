import { describe, expect, it } from 'vitest';
import { byStartTime, datesInRange, formatMinute, parseTime, weekdaysFor } from './blocks';

// 22 December 2026 is a Tuesday.
describe('weekdaysFor', () => {
  it('picks the days for each kind of repeat', () => {
    expect(weekdaysFor('daily', '2026-12-22')).toHaveLength(7);
    expect(weekdaysFor('weekdays', '2026-12-22')).toEqual([1, 2, 3, 4, 5]);
    expect(weekdaysFor('weekly', '2026-12-22')).toEqual([2]);
    expect(weekdaysFor('weekly', '2026-12-27')).toEqual([7]);
    expect(weekdaysFor('weekly', '2026-12-22', [5, 1, 3])).toEqual([1, 3, 5]);
  });
});

describe('datesInRange', () => {
  const tuesdays = { weekdays: [2], startsOn: '2026-12-22', endsOn: null };

  it('starts on the first day of the series and crosses the year end', () => {
    expect(datesInRange(tuesdays, '2026-12-01', '2027-01-06')).toEqual([
      '2026-12-22',
      '2026-12-29',
      '2027-01-05',
    ]);
  });

  it('stops on the last day of the series', () => {
    expect(datesInRange({ ...tuesdays, endsOn: '2026-12-29' }, '2026-12-01', '2027-02-01')).toEqual(
      ['2026-12-22', '2026-12-29'],
    );
  });

  it('is empty before the series starts', () => {
    expect(datesInRange(tuesdays, '2026-12-01', '2026-12-21')).toEqual([]);
  });
});

describe('times', () => {
  it('converts between minutes and clock times', () => {
    expect(parseTime('22:05')).toBe(1325);
    expect(formatMinute(1325)).toBe('22:05');
    expect(formatMinute(1470)).toBe('00:30');
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('')).toBeNull();
  });

  it('lists all-day blocks first, then by start time', () => {
    const blocks = [
      { title: 'Late', startMinute: 900 },
      { title: 'All day', startMinute: null },
      { title: 'Early', startMinute: 0 },
    ];

    expect([...blocks].sort(byStartTime).map((block) => block.title)).toEqual([
      'All day',
      'Early',
      'Late',
    ]);
  });
});
