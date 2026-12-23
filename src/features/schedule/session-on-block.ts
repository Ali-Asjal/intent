import type { Block } from '@/contracts/blocks';
import type { StartSession } from '@/contracts/sessions';
import { minutesLeft, type LocalNow } from '@/domain/schedule/outcome';

/** How a session names the block it is on. */
export const linkTo = (block: Block): Pick<StartSession, 'timeBlockId' | 'occurrence'> =>
  // An unchanged day of a repeat has no block of its own yet.
  block.seriesId && block.occurrenceDate && block.id === block.seriesId
    ? { occurrence: { seriesId: block.seriesId, date: block.occurrenceDate } }
    : { timeBlockId: block.id };

/** What a session on a block is started with. One started late lasts until the block ends. */
export function sessionOnBlock(block: Block, now: LocalNow): Omit<StartSession, 'id'> {
  const left = minutesLeft(block, now);
  return {
    ...linkTo(block),
    // An all-day block has no length, so the visitor's usual one is kept.
    ...(left === null ? {} : { plannedMinutes: left }),
  };
}
