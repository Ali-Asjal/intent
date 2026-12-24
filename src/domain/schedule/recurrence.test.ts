import { describe, expect, it } from 'vitest';
import {
  canMoveDay,
  expandSchedule,
  isAfterDone,
  nextOccurrence,
  occursOn,
  splitSeries,
  type StoredBlock,
} from './recurrence';

// 22 December 2026 is a Tuesday.
const tuesdays = { id: 's', weekdays: [2], startsOn: '2026-12-22', endsOn: null };

const stored = (fields: Partial<StoredBlock>): StoredBlock => ({
  seriesId: 's',
  occurrenceDate: '2026-12-29',
  date: '2026-12-29',
  isSkipped: false,
  ...fields,
});

const dates = (blocks: StoredBlock[], from = '2026-12-21', to = '2027-01-10') =>
  expandSchedule([tuesdays], blocks, from, to)
    .map((occurrence) => `${occurrence.date} ${occurrence.source}`)
    .sort();

describe('expandSchedule', () => {
  it('repeats weekly', () => {
    expect(dates([])).toEqual(['2026-12-22 series', '2026-12-29 series', '2027-01-05 series']);
  });

  it('shows a changed day once', () => {
    expect(dates([stored({})])).toEqual([
      '2026-12-22 series',
      '2026-12-29 stored',
      '2027-01-05 series',
    ]);
  });

  it('leaves out a skipped day', () => {
    expect(dates([stored({ isSkipped: true })])).toEqual([
      '2026-12-22 series',
      '2027-01-05 series',
    ]);
  });

  it('shows a moved day only where it is now', () => {
    const moved = stored({ date: '2026-12-31' });

    expect(dates([moved])).toContain('2026-12-31 stored');
    expect(dates([moved])).not.toContain('2026-12-29 series');
    // The new day is outside this range, but the original must stay hidden.
    expect(dates([moved], '2026-12-29', '2026-12-29')).toEqual([]);
    // Only the new day is in this one.
    expect(dates([moved], '2026-12-31', '2026-12-31')).toEqual(['2026-12-31 stored']);
  });

  it('includes a block covering several days that reaches into the range', () => {
    const trip = stored({
      seriesId: null,
      occurrenceDate: null,
      date: '2026-12-18',
      endDate: '2026-12-23',
    });

    expect(dates([trip], '2026-12-23', '2026-12-23')).toEqual(['2026-12-18 stored']);
    expect(dates([trip], '2026-12-24', '2026-12-24')).toEqual([]);
  });

  it('includes one-off blocks', () => {
    const once = stored({ seriesId: null, occurrenceDate: null, date: '2026-12-23' });

    expect(dates([once])).toContain('2026-12-23 stored');
  });
});

describe('occursOn', () => {
  it('checks the weekday and the ends of the series', () => {
    expect(occursOn(tuesdays, '2026-12-29')).toBe(true);
    expect(occursOn(tuesdays, '2026-12-30')).toBe(false);
    expect(occursOn(tuesdays, '2026-12-15')).toBe(false);
  });
});

describe('splitSeries', () => {
  it('ends the old series the day before', () => {
    expect(splitSeries(tuesdays, '2027-01-05', '2027-01-05')).toEqual({
      shift: 0,
      oldEndsOn: '2027-01-04',
      next: { weekdays: [2], startsOn: '2027-01-05', endsOn: null },
    });
  });

  it('leaves nothing of the old series when changing from its first day', () => {
    expect(splitSeries(tuesdays, '2026-12-22', '2026-12-22').oldEndsOn).toBeNull();
  });

  it('moves the pattern and the end date with the chosen day', () => {
    const rule = { weekdays: [1, 7], startsOn: '2026-12-21', endsOn: '2027-01-31' };

    expect(splitSeries(rule, '2026-12-27', '2026-12-28')).toEqual({
      shift: 1,
      oldEndsOn: '2026-12-26',
      next: { weekdays: [1, 2], startsOn: '2026-12-28', endsOn: '2027-02-01' },
    });
  });

  it('stops the old series before the new one when moving earlier', () => {
    expect(splitSeries(tuesdays, '2027-01-05', '2027-01-04')).toMatchObject({
      oldEndsOn: '2027-01-03',
      next: { weekdays: [1], startsOn: '2027-01-04' },
    });
  });
});

describe('canMoveDay', () => {
  it('is only for a repeat on one weekday, or the others would move too', () => {
    expect(canMoveDay([2])).toBe(true);
    expect(canMoveDay([1, 2, 3, 4, 5])).toBe(false);
  });
});

describe('isAfterDone', () => {
  it('drops the days of a repeating task after the one it was finished on', () => {
    const task = { seriesId: 's', date: '2026-12-23' };
    expect(isAfterDone(task, '2026-12-22')).toBe(true);
    expect(isAfterDone(task, '2026-12-23')).toBe(false);
    expect(isAfterDone(task, null)).toBe(false);
    // A one-off task stays where it was planned.
    expect(isAfterDone({ ...task, seriesId: null }, '2026-12-22')).toBe(false);
  });
});

describe('nextOccurrence', () => {
  it('finds the first day that is not skipped', () => {
    const none = new Set<string>();
    expect(nextOccurrence(tuesdays, '2026-12-01', none)).toBe('2026-12-22');
    expect(nextOccurrence(tuesdays, '2026-12-23', none)).toBe('2026-12-29');
    expect(nextOccurrence(tuesdays, '2026-12-29', new Set(['2026-12-29']))).toBe('2027-01-05');
    expect(nextOccurrence({ ...tuesdays, endsOn: '2026-12-31' }, '2026-12-30', none)).toBeNull();
  });
});
