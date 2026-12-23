/** Moves one ID a step up (-1) or down (1). Returns the same order if it cannot move. */
export function moveId(ids: readonly string[], id: string, step: -1 | 1): string[] {
  const next = [...ids];
  const from = next.indexOf(id);
  const to = from + step;
  const other = next[to];
  if (from === -1 || other === undefined) return next;
  next[to] = id;
  next[from] = other;
  return next;
}

/** True when `ids` lists every member of `current` exactly once. */
export function isReordering(current: readonly string[], ids: readonly string[]): boolean {
  if (current.length !== ids.length) return false;
  const expected = new Set(current);
  return new Set(ids).size === ids.length && ids.every((id) => expected.has(id));
}

/** Sorts items to match `ids`. Items that aren't listed stay at the end. */
export function sortByIds<Item extends { id: string }>(
  items: readonly Item[],
  ids: readonly string[],
): Item[] {
  const rank = (item: Item) => {
    const index = ids.indexOf(item.id);
    return index === -1 ? ids.length : index;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}
