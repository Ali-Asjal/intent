'use client';

import { useEffect, useRef } from 'react';
import type { Session } from '@/contracts/sessions';
import { activeMs, formatTimer } from '@/domain/sessions/time';
import { segmentsOf } from './api';
import { useTicker } from './use-ticker';

/** Shows the running session in the browser tab, so that it can be followed from elsewhere. */
export function TabTimer({ session, offset }: Readonly<{ session: Session; offset: number }>) {
  const paused = session.status === 'PAUSED';
  const elapsed = activeMs(segmentsOf(session), useTicker(!paused) + offset);
  const left = session.plannedMinutes === null ? null : session.plannedMinutes * 60_000 - elapsed;
  const time =
    left === null ? formatTimer(elapsed) : left > 0 ? `${formatTimer(left)} left` : 'Time’s up';
  const text = `${paused ? 'Paused' : time} · ${session.title}`;

  /** The page's own title, which changes when moving between pages, and what was put over it. */
  const own = useRef('');
  const shown = useRef('');
  useEffect(() => {
    if (document.title !== shown.current) own.current = document.title;
    shown.current = text;
    document.title = text;
  }, [text]);
  useEffect(
    () => () => {
      if (document.title === shown.current) document.title = own.current;
      shown.current = '';
    },
    [],
  );
  return null;
}
