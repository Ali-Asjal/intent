'use client';

import { Clock, Play } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Session } from '@/contracts/sessions';
import { recordedSpans } from '@/domain/sessions/recorded';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { clockAt } from '@/domain/sessions/time-zone';
import { goalColorClasses } from '../goals/colors';
import { dayFormat } from '../schedule/format';
import { formatMinutes } from '../schedule/outcomes';
import { useTimeFormat } from '../settings/use-clock';
import { usePoster } from '../timelapse/api';
import { useClips, type SessionFootage } from '../timelapse/clips';
import { usePages } from '../use-pages';
import { segmentsOf } from './api';

const pageSize = 30;

type SessionLogProps = {
  /** Finished sessions, the latest first. */
  sessions: readonly Session[];
  onManage: (sessionId: string) => void;
  onPlay: (sessionId: string) => void;
  /** The session whose timelapse was just closed, which takes the focus back. */
  returnTo: string | null;
};

/** Finished sessions under the day they started on. Each opens to be looked over or changed. */
export function SessionLog({ sessions, onManage, onPlay, returnTo }: Readonly<SessionLogProps>) {
  const clips = useClips();
  const { count, left, more } = usePages(
    sessions.length,
    pageSize,
    sessions.findIndex((session) => session.id === returnTo),
  );
  // Each day's total counts all of it, even if only some of the day is shown yet.
  const days = [...Map.groupBy(sessions, (session) => startOf(session).date)];
  const shownDays = [];
  let room = count;
  for (const [date, all] of days) {
    if (room <= 0) break;
    const ms = all.reduce((sum, one) => sum + activeMs(segmentsOf(one), 0), 0);
    shownDays.push({ date, sessionsThen: all.slice(0, room), ms });
    room -= all.length;
  }
  return (
    <>
      <ul aria-label="Completed sessions" className="flex flex-col gap-4">
        {shownDays.map(({ date, sessionsThen, ms }) => (
          <li key={date}>
            <h3 className="flex justify-between gap-2 border-b pb-1 text-sm font-medium">
              {dayFormat.format(date)}
              <span className="font-normal text-muted-foreground">{formatDuration(ms)}</span>
            </h3>
            <ul className="flex flex-col">
              {sessionsThen.map((session) => {
                const footage = clips.of(session.id);
                return (
                  <SessionRow
                    // A new clip brings a new picture.
                    key={`${session.id}:${footage.clip?.id ?? ''}`}
                    session={session}
                    lead={
                      <PlayButton
                        session={session}
                        footage={footage}
                        focused={session.id === returnTo}
                        onPlay={() => {
                          onPlay(session.id);
                        }}
                      />
                    }
                    onManage={() => {
                      onManage(session.id);
                    }}
                  />
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      {left > 0 && (
        <Button variant="outline" size="sm" className="self-center" onClick={more}>
          Show more ({left} left)
        </Button>
      )}
    </>
  );
}

const startOf = (session: Session) =>
  clockAt(Date.parse(session.startedAt), session.timeZone ?? undefined);

function Dot({ color }: Readonly<{ color: Session['goalColor'] }>) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-2 shrink-0 rounded-full',
        color ? goalColorClasses[color] : 'bg-(--series-other)',
      )}
    />
  );
}

function SessionRow({
  session,
  lead,
  onManage,
}: Readonly<{ session: Session; lead: ReactNode; onManage: () => void }>) {
  const { formatTime, timeRange } = useTimeFormat();
  const segments = segmentsOf(session);
  const { minute } = startOf(session);
  const spans = recordedSpans(segments, 0, session.timeZone ?? undefined);
  // From the first start to the last end, pauses included, as it took up the day.
  const last = spans.at(-1);
  const sameDay = last?.date === spans[0]?.date;
  const until = last && sameDay ? last.startMinute + last.durationMin - minute : null;

  return (
    <li className="flex items-start gap-1">
      {lead}
      <button
        type="button"
        className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-start gap-x-3 rounded-md px-2 py-2 sm:flex-nowrap text-left transition-colors hover:bg-muted"
        onClick={onManage}
      >
        <span className="mt-1.5 flex">
          <Dot color={session.goalColor} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col max-sm:basis-3/4">
          <span className="font-medium wrap-anywhere">{session.title}</span>
          <span className="text-xs wrap-anywhere text-muted-foreground">
            {until === null ? formatTime(minute) : timeRange(minute, until)}
            {session.goalTitle && ` · ${session.goalTitle}`}
            {session.tag && ` · ${session.tag}`}
          </span>
          {session.reflection && (
            <span className="mt-1 line-clamp-2 text-sm wrap-anywhere">{session.reflection}</span>
          )}
        </span>
        {/* Under the rest on phones, to leave the words the whole width. */}
        <span className="shrink-0 text-sm tabular-nums max-sm:mt-0.5 max-sm:basis-full max-sm:pl-5">
          {formatDuration(activeMs(segments, 0))}
          {session.plannedMinutes !== null && (
            <span className="text-muted-foreground">
              {' '}
              of {formatMinutes(session.plannedMinutes)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/** A session's timelapse, or a clock in its place. */
function PlayButton({
  session,
  footage: { clip, capture },
  focused,
  onPlay,
}: Readonly<{
  session: Session;
  footage: SessionFootage;
  focused: boolean;
  onPlay: () => void;
}>) {
  const frameCount = capture?.frameCount ?? 0;
  const poster = usePoster(session.id, clip?.poster ?? null, frameCount);
  const shape =
    'relative my-2 flex aspect-video w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted';
  if (!clip && frameCount === 0) {
    return (
      <span aria-hidden className={shape}>
        <Clock className="size-4 text-muted-foreground" />
      </span>
    );
  }
  return (
    <button
      type="button"
      autoFocus={focused}
      aria-label={`Play the timelapse of ${session.title}`}
      title="Play the timelapse"
      className={cn(shape, 'group cursor-pointer')}
      onClick={onPlay}
    >
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element -- a frame held in memory, which the image optimiser can't see
        <img src={poster} alt="" className="size-full object-contain" />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/35 transition-colors group-hover:bg-black/55">
        <Play aria-hidden className="size-4 fill-white text-white" />
      </span>
    </button>
  );
}
