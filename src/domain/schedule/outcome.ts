import type { BlockKind } from './blocks';
import type { LocalDate } from './calendar';

/** What became of a plan. Only deep work and tasks can be missed: an event isn't timed work. */
export type OutcomeState = 'planned' | 'active' | 'worked' | 'missed';
export type Outcome = { state: OutcomeState; ms: number };

export type PlannedBlock = {
  kind: BlockKind;
  date: LocalDate;
  /** Both are `null` for all day. */
  startMinute: number | null;
  durationMin: number | null;
  completed: boolean;
};

/** The visitor's local day, and minutes after midnight. */
export type LocalNow = { date: LocalDate; minute: number };

type Timed = { startMinute: number; durationMin: number };
type Work = { live: boolean; ms: number };

const isTimed = <Block extends PlannedBlock>(block: Block): block is Block & Timed =>
  block.startMinute !== null && block.durationMin !== null;

/** Time set aside for focused work, which sessions are measured against. */
const isWork = <Block extends PlannedBlock>(block: Block): block is Block & Timed =>
  block.kind !== 'EVENT' && isTimed(block);

const hasEnded = (block: PlannedBlock & Timed, now: LocalNow) =>
  block.date < now.date ||
  (block.date === now.date && block.startMinute + block.durationMin <= now.minute);

/** Compares a block with the sessions on it. */
export function outcomeOf(block: PlannedBlock, sessions: readonly Work[], now: LocalNow): Outcome {
  const ms = sessions.reduce((total, session) => total + session.ms, 0);
  if (sessions.some((session) => session.live)) return { state: 'active', ms };
  if (sessions.length > 0) return { state: 'worked', ms };
  const missed = isWork(block) && !block.completed && hasEnded(block, now);
  return { state: missed ? 'missed' : 'planned', ms };
}

/** How far from its plan work can be and still be drawn on it. */
const nearby = 30;

/** Whether work is close enough to its plan to be drawn on it, rather than beside it. */
export function isOnPlan(
  span: { date: LocalDate } & Timed,
  block: Pick<PlannedBlock, 'date' | 'startMinute' | 'durationMin'>,
): boolean {
  const { date, startMinute, durationMin } = block;
  if (startMinute === null || durationMin === null || date !== span.date) return false;
  return (
    span.startMinute <= startMinute + durationMin + nearby &&
    span.startMinute + span.durationMin >= startMinute - nearby
  );
}

/** How long before a block it can be started. */
const early = 10;

/** The block to be working on now, or `null`. The latest to begin wins. */
export function blockToStart<Block extends PlannedBlock>(
  blocks: readonly Block[],
  now: LocalNow,
): Block | null {
  return (
    blocks
      .filter(isWork)
      .filter(
        (block) =>
          block.date === now.date &&
          !block.completed &&
          block.startMinute - early <= now.minute &&
          !hasEnded(block, now),
      )
      .sort((a, b) => b.startMinute - a.startMinute)[0] ?? null
  );
}

/** How long a session on a block should last: what is left of it, once it has begun. */
export function minutesLeft(block: PlannedBlock, now: LocalNow): number | null {
  if (!isTimed(block)) return null;
  const begun = block.date === now.date && block.startMinute < now.minute;
  if (!begun || hasEnded(block, now)) return block.durationMin;
  return block.startMinute + block.durationMin - now.minute;
}

export const plannedMinutes = (blocks: readonly PlannedBlock[]) =>
  blocks.filter(isWork).reduce((total, block) => total + block.durationMin, 0);
