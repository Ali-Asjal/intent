import type { Block } from '@/contracts/blocks';
import type { Session } from '@/contracts/sessions';
import { isOnPlan, outcomeOf, type LocalNow } from '@/domain/schedule/outcome';
import { recordedSpans } from '@/domain/sessions/recorded';
import { isLive } from '@/domain/sessions/session';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { segmentsOf } from '../sessions/api';
import type { CalendarBlock, PlanResult } from './block-style';

/** Minutes as a total, such as `1h 30m`. */
export const formatMinutes = (minutes: number) => formatDuration(minutes * 60_000);

/** `52m of 1h`, or only the time worked for a block without a length. */
export const workedLabel = (ms: number, durationMin: number | null) =>
  durationMin === null
    ? formatDuration(ms)
    : `${formatDuration(ms)} of ${formatMinutes(durationMin)}`;

function labelOf({ state, ms }: ReturnType<typeof outcomeOf>, block: Block) {
  if (state === 'planned') return null;
  if (state === 'missed') return 'Missed';
  return state === 'active' ? 'In progress' : workedLabel(ms, block.durationMin);
}

/**
 * Compares each block with the sessions on it. Also gives the work to draw on each block, and what
 * is left to draw as entries of its own: work without a plan, or far from it.
 */
export function comparePlans(
  blocks: readonly Block[],
  sessions: readonly Session[],
  now: LocalNow,
  /** The server's clock, which sessions are measured by. */
  serverNow: number,
) {
  const byBlock = Map.groupBy(
    sessions.filter((session) => session.timeBlockId !== null),
    (session) => session.timeBlockId,
  );
  /** The spans drawn on a block, by session and position. */
  const drawn = new Set<string>();

  const compared = blocks.map((block): CalendarBlock => {
    const own = byBlock.get(block.id) ?? [];
    const outcome = outcomeOf(
      block,
      own.map((session) => ({
        live: isLive(session.status),
        ms: activeMs(segmentsOf(session), serverNow),
      })),
      now,
    );
    const work = own.flatMap((session) =>
      recordedSpans(segmentsOf(session), serverNow, session.timeZone ?? undefined).filter(
        (span, index) => {
          const fits = isOnPlan(span, block);
          if (fits) drawn.add(`${session.id}:${String(index)}`);
          return fits;
        },
      ),
    );
    const result: PlanResult = { state: outcome.state, label: labelOf(outcome, block), work };
    return { ...block, result };
  });

  return {
    blocks: compared,
    isDrawn: (sessionId: string, index: number) => drawn.has(`${sessionId}:${String(index)}`),
  };
}
