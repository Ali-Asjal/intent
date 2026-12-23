import { describe, expect, it } from 'vitest';
import { placeAt, resizeTo, selectionBetween } from './grid';
import { layoutDay, shortestShown } from './layout';

const block = (name: string, startMinute: number, durationMin: number) => ({
  name,
  startMinute,
  durationMin,
});

const placed = (...blocks: ReturnType<typeof block>[]) =>
  Object.fromEntries(
    layoutDay(blocks).map(({ item, column, columns, span }) => [
      item.name,
      [column, columns, span],
    ]),
  );

describe('layoutDay', () => {
  it('gives blocks that only touch the full width', () => {
    expect(placed(block('a', 540, 60), block('b', 600, 60))).toEqual({
      a: [0, 1, 1],
      b: [0, 1, 1],
    });
  });

  it('puts overlapping blocks side by side', () => {
    expect(placed(block('a', 540, 90), block('b', 600, 60))).toEqual({
      a: [0, 2, 1],
      b: [1, 2, 1],
    });
  });

  it('reuses a column that has become free within a group', () => {
    expect(placed(block('long', 540, 180), block('b', 540, 30), block('c', 600, 30))).toEqual({
      long: [0, 2, 1],
      b: [1, 2, 1],
      c: [1, 2, 1],
    });
  });

  it('spreads a block into free columns on its right', () => {
    expect(
      placed(block('a', 540, 60), block('b', 540, 60), block('c', 540, 120), block('d', 600, 60)),
    ).toMatchObject({ d: [1, 3, 2] });
  });

  it('keeps very short blocks from covering each other', () => {
    expect(placed(block('a', 540, 5), block('b', 550, 5))).toEqual({ a: [0, 2, 1], b: [1, 2, 1] });
    expect(layoutDay([block('a', 540, 5)])[0]?.endMinute).toBe(540 + shortestShown);
  });

  it('cuts blocks off at midnight', () => {
    expect(layoutDay([block('late', 1380, 240)])[0]?.endMinute).toBe(1440);
  });
});

describe('grid', () => {
  it('snaps a moved block to quarter hours inside the day', () => {
    expect(placeAt(547, 60)).toEqual({ startMinute: 540, durationMin: 60 });
    expect(placeAt(-30, 60)).toEqual({ startMinute: 0, durationMin: 60 });
    expect(placeAt(1430, 60)).toEqual({ startMinute: 1380, durationMin: 60 });
  });

  it('resizes to at least a quarter hour and no further than midnight', () => {
    expect(resizeTo(540, 668)).toEqual({ startMinute: 540, durationMin: 135 });
    expect(resizeTo(540, 500)).toEqual({ startMinute: 540, durationMin: 15 });
    expect(resizeTo(1380, 2000)).toEqual({ startMinute: 1380, durationMin: 60 });
  });

  it('covers the quarter hours a drag passed over, in either direction', () => {
    expect(selectionBetween(542, 610)).toEqual({ startMinute: 540, durationMin: 75 });
    expect(selectionBetween(610, 542)).toEqual({ startMinute: 540, durationMin: 75 });
    expect(selectionBetween(540, 540)).toEqual({ startMinute: 540, durationMin: 15 });
    expect(selectionBetween(1439, 1500)).toEqual({ startMinute: 1425, durationMin: 15 });
  });
});
