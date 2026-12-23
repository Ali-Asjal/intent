import { describe, expect, it } from 'vitest';
import { isReordering, moveId, sortByIds } from './order';

const ids = ['a', 'b', 'c'];

describe('moveId', () => {
  it('swaps an item with its neighbour', () => {
    expect(moveId(ids, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(ids, 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('leaves the order alone at either end or for an unknown item', () => {
    expect(moveId(ids, 'a', -1)).toEqual(ids);
    expect(moveId(ids, 'c', 1)).toEqual(ids);
    expect(moveId(ids, 'x', 1)).toEqual(ids);
  });
});

describe('isReordering', () => {
  it('accepts the same items in another order', () => {
    expect(isReordering(ids, ['c', 'a', 'b'])).toBe(true);
  });

  it.each([[['a', 'b']], [['a', 'b', 'b']], [['a', 'b', 'x']], [['a', 'b', 'c', 'x']]])(
    'rejects %j',
    (candidate) => {
      expect(isReordering(ids, candidate)).toBe(false);
    },
  );
});

describe('sortByIds', () => {
  it('follows the given order and leaves unlisted items at the end', () => {
    const items = [{ id: 'a' }, { id: 'new' }, { id: 'b' }];

    expect(sortByIds(items, ['b', 'a'])).toEqual([{ id: 'b' }, { id: 'a' }, { id: 'new' }]);
  });
});
