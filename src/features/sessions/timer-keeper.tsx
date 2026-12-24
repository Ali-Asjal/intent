'use client';

import { useEffect, useEffectEvent, useRef } from 'react';
import { useToast } from '@/components/ui/toast';
import type { Session } from '@/contracts/sessions';
import { dueChange } from '@/domain/sessions/pomodoro';
import { useRecording } from '../recording/context';
import { useAutoRounds, useTimerSound } from '../settings/preferences';
import { segmentsOf, useSessionChange } from './api';
import { chime } from './chime';
import { isTicking, readingOf } from './timer-words';
import { useTicker } from './use-ticker';

/** How long after something ended it is still worth saying. */
const newsFor = 90_000;
/** How long to wait before asking again for a change that didn't arrive. */
const retryAfter = 5_000;

type TimerKeeperProps = {
  session: Session;
  /** How far the browser's clock is behind the server's. */
  offset: number;
  /** The timer itself is out of sight, so what happens to it is said in words. */
  minimised: boolean;
};

/** Moves a pomodoro through its rounds, and says when a round, break or countdown ends. */
export function TimerKeeper({ session, offset, minimised }: Readonly<TimerKeeperProps>) {
  const change = useSessionChange(session.id);
  const toast = useToast();
  const [autoRounds] = useAutoRounds();
  const [sound] = useTimerSound();
  const { phase: camera } = useRecording();
  const now = useTicker(isTicking(session)) + offset;
  const segments = segmentsOf(session);
  const reading = readingOf(session, now);

  const due = session.pomodoro && dueChange(segments, session.pomodoro, now);
  // The camera must not come back on by itself, so a recorded round waits to be started.
  const wanted =
    due && (due.action === 'pause' || (autoRounds && camera !== 'paused')) ? due : null;
  const attempt = Math.floor(now / retryAfter);
  const follow = useEffectEvent(() => {
    if (!wanted || change.isPending) return;
    change.mutate(
      wanted.action === 'pause'
        ? { action: 'pause', endedAt: new Date(wanted.at).toISOString() }
        : { action: 'resume' },
    );
  });
  useEffect(() => {
    follow();
  }, [wanted?.action, segments.length, attempt]);

  const { phase, kind } = reading;
  const moment = `${phase ? `${phase.name} ${String(phase.round)}` : session.timerMode} ${kind}`;
  const last = useRef<string | null>(null);
  const announce = useEffectEvent(() => {
    const isNew = last.current !== null && last.current !== moment;
    last.current = moment;
    if (!isNew) return;
    const resting = phase !== null && phase.name !== 'focus';
    const since = resting && kind === 'left' ? now - phase.startedAt : reading.ms;
    const news =
      resting && kind === 'left'
        ? `Round ${String(phase.round)} done. Time for a ${phase.name === 'break' ? 'short' : 'long'} break.`
        : kind === 'over'
          ? resting
            ? 'Your break is over.'
            : 'Time’s up.'
          : null;
    if (news === null || since > newsFor) return;
    if (sound) chime(resting && kind === 'over' ? 'work' : 'rest');
    if (minimised) toast.show({ message: news });
  });
  useEffect(() => {
    announce();
  }, [moment]);

  return null;
}
