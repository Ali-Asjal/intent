import { describe, expect, it } from 'vitest';
import { addDays, toLocalDate, weekOf, addMonths, monthGrid } from './calendar';

describe('toLocalDate', () => {
  it('uses the local calendar day, padded', () => {
    expect(toLocalDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('handles leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('weekOf', () => {
  const week = [
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ];

  it('runs from Monday to Sunday', () => {
    expect(weekOf('2026-12-23')).toEqual(week);
  });

  it('keeps Monday and Sunday in the same week', () => {
    expect(weekOf('2026-12-21')).toEqual(week);
    expect(weekOf('2026-12-27')).toEqual(week);
  });
});

describe('months', () => {
  it('moves by months, stopping at the end of a shorter one', () => {
    expect(addMonths('2026-12-22', 1)).toBe('2027-01-22');
    expect(addMonths('2026-12-22', -12)).toBe('2025-12-22');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  });

  it('covers a month with whole weeks starting on Monday', () => {
    const december = monthGrid('2026-12-22');

    expect(december).toHaveLength(35);
    expect([december[0], december.at(-1)]).toEqual(['2026-11-30', '2027-01-03']);
    // February 2027 starts on a Monday and is exactly four weeks.
    expect(monthGrid('2027-02-10')).toHaveLength(28);
    expect(monthGrid('2026-08-01')).toHaveLength(42);
  });
});
