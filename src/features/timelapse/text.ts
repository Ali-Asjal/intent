import type { Session } from '@/contracts/sessions';
import { formatMinute, type Clock } from '@/domain/schedule/blocks';
import { activeMs, activeMsBetween, formatDuration } from '@/domain/sessions/time';
import { clockAt } from '@/domain/sessions/time-zone';
import { tagLength } from '@/domain/goals/tag';
import type { Moment } from '@/domain/timelapse/edit';
import type { Extras } from '@/media/render/renderer';
import type { Render } from '@/media/storage/frame-store';
import { dayFormat } from '../schedule/format';
import { segmentsOf } from '../sessions/api';

const startOf = (session: Pick<Session, 'startedAt' | 'timeZone'>) =>
  clockAt(Date.parse(session.startedAt), session.timeZone ?? undefined);

export const dateOf = (session: Pick<Session, 'startedAt' | 'timeZone'>) => startOf(session).date;

export const focusedMs = (session: Session) => activeMs(segmentsOf(session), 0);

/** What a sticker's tag says until it is changed: the session's tag, else its goal, else its title. */
export function defaultTag({
  tag,
  goalTitle,
  title,
}: Pick<Session, 'tag' | 'goalTitle' | 'title'>) {
  const words = tag ?? goalTitle ?? title;
  return words.length > tagLength ? `${words.slice(0, tagLength - 1).trimEnd()}…` : words;
}

/** What the clocks said at each frame of a session's clip. */
export function momentsOf(session: Session, clip: Pick<Render, 'times' | 'durationMs' | 'fps'>) {
  const segments = segmentsOf(session);
  const start = Date.parse(session.startedAt);
  const end = session.endedAt === null ? start : Date.parse(session.endedAt);
  const count = Math.max(1, Math.round((clip.durationMs / 1000) * clip.fps));
  const times =
    clip.times ??
    Array.from({ length: count }, (_, index) => start + ((end - start) * index) / count);
  return times.map((at): Moment => ({
    focusedMs: activeMsBetween(segments, -Infinity, at, at),
    second: clockAt(at, session.timeZone ?? undefined).minute * 60 + (Math.floor(at / 1000) % 60),
  }));
}

export function extrasOf(
  session: Session,
  moments: readonly Moment[],
  tag: string | null,
  clock: Clock,
): Extras {
  const { date, minute } = startOf(session);
  const totalMs = focusedMs(session);
  return {
    words: {
      tag: tag ?? defaultTag(session),
      duration: formatDuration(totalMs),
      date: `${dayFormat.format(date)} · ${formatMinute(minute, clock)}`,
    },
    moments,
    totalMs,
    clock,
  };
}
