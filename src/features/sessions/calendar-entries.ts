import type { Session } from '@/contracts/sessions';
import { recordedSpans } from '@/domain/sessions/recorded';
import type { CalendarBlock } from '../schedule/block-style';
import { segmentsOf } from './api';

/**
 * Sessions as deep work on the calendar. They are worked out from the recorded times rather than
 * stored as blocks, so the calendar can't disagree with the history.
 */
export function calendarEntries(sessions: readonly Session[], now: number): CalendarBlock[] {
  return sessions.flatMap((session) =>
    recordedSpans(segmentsOf(session), now, session.timeZone ?? undefined).map((span, index) => ({
      ...span,
      id: `session:${session.id}:${String(index)}:${span.date}`,
      sessionId: session.id,
      seriesId: null,
      occurrenceDate: null,
      title: session.title,
      notes: session.reflection,
      kind: 'DEEP_WORK' as const,
      endDate: null,
      isImportant: false,
      completed: false,
      completedAt: null,
      weekdays: [],
      goalId: session.goalId,
      milestoneId: session.milestoneId,
      color: null,
      goalColor: session.goalColor,
    })),
  );
}
