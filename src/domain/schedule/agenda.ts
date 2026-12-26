import { hasEnded, isTimed, type LocalNow, type PlannedBlock, type Timed } from './outcome';

export type Agenda<Block> = {
  /** `now` has begun, `next` is later today, and `anytime` has no time of its own. */
  state: 'now' | 'next' | 'anytime';
  block: Block;
  /** What follows it today. */
  then: Block | null;
};

const isEvent = ({ kind }: PlannedBlock) => kind === 'EVENT';

/**
 * What the plan for today says to do now, or else next. `blocks` are those of today. `null` when
 * nothing is left.
 */
export function agendaOf<Block extends PlannedBlock>(
  blocks: readonly Block[],
  now: LocalNow,
): Agenda<Block> | null {
  const open = blocks.filter((block) => !block.completed);
  const timed = open
    .filter((block): block is Block & Timed => isTimed(block) && !hasEnded(block, now))
    .sort((a, b) => a.startMinute - b.startMinute);
  // Work first, because an event such as a birthday isn't something to do.
  const [anytime = null] = open
    .filter((block) => !isTimed(block))
    .sort((a, b) => Number(isEvent(a)) - Number(isEvent(b)));

  const begun = timed.filter((block) => block.startMinute <= now.minute);
  const [next = null, afterNext = null] = timed.filter((block) => block.startMinute > now.minute);
  // Where plans overlap, work goes before an event, and then whichever began last.
  const current = begun.findLast((block) => !isEvent(block)) ?? begun.at(-1);

  if (current) return { state: 'now', block: current, then: next ?? anytime };
  if (next) return { state: 'next', block: next, then: afterNext ?? anytime };
  return anytime && { state: 'anytime', block: anytime, then: null };
}
