'use client';

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Session } from '@/contracts/sessions';
import { needsCheck, plannedEnd } from '@/domain/sessions/overrun';
import { endTime } from '@/domain/sessions/session';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { clockAt } from '@/domain/sessions/time-zone';
import { formatMinute } from '@/domain/schedule/blocks';
import { useNow } from '../schedule/use-now';
import { useTimeFormat } from '../settings/use-clock';
import { segmentsOf, useSessionChange } from './api';

const minute = 60_000;
/** A page this long without running was probably on a sleeping computer. */
const longGap = 30 * minute;
/** How long "Keep going" lasts before asking again. */
const quietFor = 60 * minute;

type Gap = { from: number; to: number };

/** The last long stretch in which this page did not run, by the browser's clock. */
function useGap() {
  const [gap, setGap] = useState<Gap | null>(null);
  const seen = useRef<number | null>(null);

  const look = useEffectEvent(() => {
    const now = Date.now();
    if (seen.current !== null && now - seen.current >= longGap) {
      setGap({ from: seen.current, to: now });
    }
    seen.current = now;
  });

  useEffect(() => {
    const listener = () => {
      look();
    };
    listener();
    const timer = setInterval(listener, 15_000);
    document.addEventListener('visibilitychange', listener);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', listener);
    };
  }, []);

  return [
    gap,
    () => {
      setGap(null);
    },
  ] as const;
}

/** The value of a `datetime-local` field. */
function fieldValue(time: number) {
  const { date, minute: at } = clockAt(time);
  return `${date}T${formatMinute(at)}`;
}

type StillWorkingProps = {
  session: Session;
  /** How far the browser's clock is behind the server's. */
  offset: number;
  onFinished: (session: Session) => void;
};

/** Asks about a session that may have been left running, before it spoils the totals. */
export function StillWorking({ session, offset, onFinished }: Readonly<StillWorkingProps>) {
  const browserNow = useNow()?.getTime() ?? null;
  const [gap, clearGap] = useGap();
  const [quietUntil, setQuietUntil] = useState(0);
  // Opens just after the focus view. Two dialogs opening at once each hide the other from
  // assistive technology.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setReady(true);
    });
    return () => {
      clearTimeout(timer);
    };
  }, []);
  if (browserNow === null || !ready) return null;

  const now = browserNow + offset;
  const segments = segmentsOf(session);
  const open = segments.at(-1);
  // Only a gap the session was running through.
  // A pomodoro closes its own rounds on time, however long the computer slept.
  const away =
    session.timerMode !== 'POMODORO' &&
    gap &&
    open?.endedAt === null &&
    gap.from + offset >= open.startedAt
      ? gap
      : null;
  const overdue = needsCheck(segments, session.plannedMinutes, now);
  const asking = open?.endedAt === null && (away !== null || (overdue && now >= quietUntil));

  function keepGoing() {
    clearGap();
    setQuietUntil(now + quietFor);
  }

  return (
    <Dialog
      open={asking}
      onOpenChange={(next) => {
        if (!next) keepGoing();
      }}
      title="Still working?"
    >
      {asking && (
        <CheckForm
          session={session}
          offset={offset}
          onFinished={onFinished}
          away={away}
          suggested={away ? away.from + offset : plannedEnd(segments, session.plannedMinutes)}
          onKeepGoing={keepGoing}
        />
      )}
    </Dialog>
  );
}

function CheckForm({
  session,
  offset,
  onFinished,
  away,
  suggested,
  onKeepGoing,
}: StillWorkingProps & {
  away: Gap | null;
  /** When the work most likely stopped, by the server's clock. */
  suggested: number | null;
  onKeepGoing: () => void;
}) {
  const fieldId = useId();
  const change = useSessionChange(session.id, onFinished);
  const segments = segmentsOf(session);
  const begun = segments.at(-1)?.startedAt ?? 0;
  // As of opening, so the numbers hold still while they are read.
  const [now] = useState(() => Date.now() + offset);
  // `null` until edited. The field has no seconds, so reading it back would lose some.
  const [edited, setEdited] = useState<string | null>(null);
  const [first] = useState(suggested ?? now);

  // Without seconds, the first minute can seem to be before the start.
  const chosen = edited === null ? first : Math.max(new Date(edited).getTime() + offset, begun);
  const end = Number.isNaN(chosen) ? null : endTime(segments, chosen, now);
  const { formatTime } = useTimeFormat();
  const elapsed = activeMs(segments, now);
  const planned = session.plannedMinutes === null ? null : session.plannedMinutes * minute;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (end === null) return;
        change.mutate({ action: 'complete', endedAt: new Date(end).toISOString() });
      }}
    >
      <p className="text-sm wrap-anywhere">
        {away
          ? `Nothing ran here from ${formatTime(clockAt(away.from).minute)} to ${formatTime(clockAt(away.to).minute)}, but “${session.title}” kept counting.`
          : `“${session.title}” has been running for ${formatDuration(elapsed)}${planned === null ? '' : `, ${formatDuration(elapsed - planned)} past its plan`}.`}
      </p>
      <div className="flex flex-col gap-1">
        <Label htmlFor={fieldId}>I stopped at</Label>
        <Input
          id={fieldId}
          type="datetime-local"
          required
          min={fieldValue(begun - offset)}
          max={fieldValue(now - offset)}
          value={edited ?? fieldValue(first - offset)}
          onChange={(event) => {
            setEdited(event.target.value);
          }}
        />
        <p role="status" className="text-sm text-muted-foreground">
          {end !== null && `Keeps ${formatDuration(activeMs(segments, end))} of focus.`}
        </p>
      </div>
      {change.error && (
        <p role="alert" className="text-sm">
          {change.error.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" variant="outline" disabled={change.isPending || end === null}>
          Finish then
        </Button>
        <Button autoFocus disabled={change.isPending} onClick={onKeepGoing}>
          Keep going
        </Button>
      </div>
    </form>
  );
}
