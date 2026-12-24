import { describe, expect, it } from 'vitest';
import {
  byStartTime,
  datesInRange,
  formatHour,
  formatMinute,
  formatSpan,
  parseTime,
  weekdaysFor,
} from './blocks';

// 22 December 2026 is a Tuesday.
describe('weekdaysFor', () => {
  it('picks the days for each kind of repeat', () => {
    expect(weekdaysFor('daily', '2026-12-22')).toHaveLength(7);
    expect(weekdaysFor('weekdays', '2026-12-22')).toEqual([1, 2, 3, 4, 5]);
    expect(weekdaysFor('weekends', '2026-12-22')).toEqual([6, 7]);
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

  it('writes times by the 12-hour clock', () => {
    expect([0, 545, 720, 1325, 1440].map((minute) => formatMinute(minute, '12'))).toEqual([
      '12:00 AM',
      '9:05 AM',
      '12:00 PM',
      '10:05 PM',
      '12:00 AM',
    ]);
    expect(formatHour(9, '12')).toBe('9 AM');
    expect(formatHour(9, '24')).toBe('09:00');
  });

  it('writes AM or PM once when both ends of a range share it', () => {
    expect(formatSpan(540, 630, '12')).toBe('9:00 – 10:30 AM');
    expect(formatSpan(660, 780, '12')).toBe('11:00 AM – 1:00 PM');
    expect(formatSpan(1380, 1440, '12')).toBe('11:00 PM – 12:00 AM');
    expect(formatSpan(0, 1439, '12')).toBe('12:00 AM – 11:59 PM');
    expect(formatSpan(540, 630, '24')).toBe('09:00 – 10:30');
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
