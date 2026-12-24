import type { Block, UpdateBlock } from '@/contracts/blocks';

export type BlockRequest = { method: 'POST' | 'PATCH' | 'DELETE'; path: string; body?: unknown };

/** Which days of a repeating block a change applies to. */
export type Scope = 'day' | 'future' | 'all';

/** Stays the same when a day of a repeat is first changed and gets its own record. */
export const keyOf = (block: Block) =>
  block.seriesId ? `${block.seriesId}:${String(block.occurrenceDate)}` : block.id;

const pathOf = (block: Block) =>
  block.seriesId
    ? `/series/${block.seriesId}/occurrences/${String(block.occurrenceDate)}`
    : `/blocks/${block.id}`;

export function editRequest(
  block: Block,
  changes: UpdateBlock,
  scope: Scope,
  /** The ID of the series that following events move to. */
  nextId: string,
): BlockRequest {
  if (scope === 'day' || !block.seriesId) {
    return { method: 'PATCH', path: pathOf(block), body: changes };
  }
  // Importance belongs to single days, so a whole repeat does not take it.
  const shared = { ...changes, isImportant: undefined };
  return {
    method: 'PATCH',
    path: `/series/${block.seriesId}`,
    body: {
      ...shared,
      from: block.occurrenceDate,
      ...(scope === 'all' ? { all: true } : { nextId }),
    },
  };
}

/** A task is done when its milestone is. */
export const toggleRequest = (block: Block): BlockRequest => ({
  method: 'PATCH',
  path: `/milestones/${String(block.milestoneId)}`,
  body: { completed: !block.completed },
});

export function removeRequest(block: Block, scope: Scope): BlockRequest {
  if (scope === 'day' || !block.seriesId) return { method: 'DELETE', path: pathOf(block) };
  const from = scope === 'future' ? `?from=${String(block.occurrenceDate)}` : '';
  return { method: 'DELETE', path: `/series/${block.seriesId}${from}` };
}
