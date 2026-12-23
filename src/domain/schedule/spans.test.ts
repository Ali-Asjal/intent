import { describe, expect, it } from 'vitest';
import { weekOf } from './calendar';
import { coversDay, layoutSpans } from './spans';

// The week of Monday 21 December 2026.
const week = weekOf('2026-12-22');

const block = (name: string, date: string, endDate: string | null = null) => ({
  name,
  date,
  endDate,
  startMinute: null,
});

const placed = (...blocks: ReturnType<typeof block>[]) =>
  Object.fromEntries(
    layoutSpans(blocks, week).map(({ item, start, length, lane }) => [
      item.name,
      [start, length, lane],
    ]),
  );

describe('layoutSpans', () => {
  it('gives each block its days and a free line', () => {
    expect(
      placed(
        block('trip', '2026-12-22', '2026-12-24'),
        block('wed', '2026-12-23'),
        block('fri', '2026-12-25'),
      ),
    ).toEqual({ trip: [1, 3, 0], wed: [2, 1, 1], fri: [4, 1, 0] });
  });

  it('cuts a bar at the ends of the row and says that it carries on', () => {
    const [segment] = layoutSpans([block('long', '2026-12-18', '2027-01-04')], week);

    expect(segment).toMatchObject({ start: 0, length: 7, before: true, after: true });
  });

  it('leaves out blocks outside the row', () => {
    expect(placed(block('past', '2026-12-01', '2026-12-20'))).toEqual({});
  });
});

describe('coversDay', () => {
  it('includes both ends', () => {
    const trip = block('trip', '2026-12-22', '2026-12-24');

    expect(
      ['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25'].map((day) => coversDay(trip, day)),
    ).toEqual([false, true, true, false]);
  });
});
