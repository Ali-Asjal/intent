'use client';

import { useEffect, useRef } from 'react';
import type { Session } from '@/contracts/sessions';
import { isResting, isTicking, readingOf, stateText, timerText } from './timer-words';
import { useTicker } from './use-ticker';

/** Shows the running session in the browser tab, so that it can be followed from elsewhere. */
export function TabTimer({ session, offset }: Readonly<{ session: Session; offset: number }>) {
  const paused = session.status === 'PAUSED';
  const now = useTicker(isTicking(session)) + offset;
  const reading = readingOf(session, now);
  const state = stateText(reading, paused);
  const planned = session.plannedMinutes === null ? null : session.plannedMinutes * 60_000;
  // A stopwatch with a plan says how much of it is left, which is more use from another tab.
  const left = reading.kind === 'worked' && planned !== null ? planned - reading.ms : null;
  const time =
    left === null
      ? timerText(reading)
      : left > 0
        ? timerText({ ...reading, ms: left, kind: 'left' })
        : null;
  const word = isResting(reading) ? `${state} ${timerText(reading)}` : null;
  const said =
    word ??
    (paused
      ? 'Paused'
      : time === null || reading.kind === 'over'
        ? 'Time’s up'
        : left !== null || reading.kind === 'left'
          ? `${time} left`
          : time);
  const text = `${said} · ${session.title}`;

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
