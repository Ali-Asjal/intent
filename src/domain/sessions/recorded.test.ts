import { describe, expect, it } from 'vitest';
import { recordedSpans } from './recorded';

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
