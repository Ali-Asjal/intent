import { describe, expect, it } from 'vitest';
import { daysWorked, recordedSpans } from './recorded';

// Local times, as the calendar shows them.
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();

describe('recorded spans', () => {
  it('puts a session where it ran', () => {
    expect(recordedSpans([{ startedAt: at(23, 9), endedAt: at(23, 10, 30) }], 0)).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 90 },
    ]);
  });

  it('joins short pauses and keeps long ones apart', () => {
    const spans = recordedSpans(
      [
        { startedAt: at(23, 9), endedAt: at(23, 9, 30) },
        { startedAt: at(23, 9, 33), endedAt: at(23, 10) },
        { startedAt: at(23, 11), endedAt: at(23, 11, 15) },
      ],
      0,
    );
    expect(spans).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 60 },
      { date: '2026-12-23', startMinute: 660, durationMin: 15 },
    ]);
  });

  it('runs a live segment up to now', () => {
    expect(recordedSpans([{ startedAt: at(23, 9), endedAt: null }], at(23, 9, 20))).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 20 },
    ]);
  });

  it('cuts at midnight', () => {
    expect(recordedSpans([{ startedAt: at(23, 23), endedAt: at(24, 1) }], 0)).toEqual([
      { date: '2026-12-23', startMinute: 1380, durationMin: 60 },
      { date: '2026-12-24', startMinute: 0, durationMin: 60 },
    ]);
  });

  it('shows a session of a few seconds', () => {
    expect(recordedSpans([{ startedAt: at(23, 9), endedAt: at(23, 9) + 5000 }], 0)).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 1 },
    ]);
  });
});

describe('time zones', () => {
  const utc = (time: string) => Date.parse(`2026-${time}:00Z`);
  const spanIn = (zone: string, from: string, to: string) =>
    recordedSpans([{ startedAt: utc(from), endedAt: utc(to) }], 0, zone);

  it('stays at the time it was where the work was done', () => {
    expect(spanIn('Europe/London', '12-23T09:00', '12-23T10:00')).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 60 },
    ]);
    expect(spanIn('Pacific/Auckland', '12-22T20:00', '12-22T21:00')).toEqual([
      { date: '2026-12-23', startMinute: 540, durationMin: 60 },
    ]);
  });

  it('keeps the real length when the clocks change', () => {
    // 01:30 to 01:10, an hour having been repeated.
    expect(spanIn('Europe/London', '10-25T00:30', '10-25T01:10')).toEqual([
      { date: '2026-10-25', startMinute: 90, durationMin: 40 },
    ]);
    // 00:30 to 02:30, an hour having been left out.
    expect(spanIn('Europe/London', '03-29T00:30', '03-29T01:30')).toEqual([
      { date: '2026-03-29', startMinute: 30, durationMin: 60 },
    ]);
  });

  it('cuts at midnight there, even where the clocks skip it', () => {
    expect(spanIn('Asia/Tokyo', '12-23T14:30', '12-23T15:30')).toEqual([
      { date: '2026-12-23', startMinute: 1410, durationMin: 30 },
      { date: '2026-12-24', startMinute: 0, durationMin: 30 },
    ]);
    // In Beirut, 28 March 2027 begins at 01:00.
    const from = Date.parse('2027-03-27T21:30:00Z');
    expect(
      recordedSpans([{ startedAt: from, endedAt: from + 60 * 60_000 }], 0, 'Asia/Beirut'),
    ).toEqual([
      { date: '2027-03-27', startMinute: 1410, durationMin: 30 },
      { date: '2027-03-28', startMinute: 60, durationMin: 30 },
    ]);
  });

  it('counts both days of work that crosses midnight', () => {
    expect(daysWorked([{ startedAt: at(23, 23), endedAt: at(24, 1) }], 0)).toEqual([
      '2026-12-23',
      '2026-12-24',
    ]);
  });
});
