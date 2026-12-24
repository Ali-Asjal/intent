import { phaseOf, type Phase, type Pomodoro } from './pomodoro';
import type { Segment } from './session';
import { activeMs } from './time';

/** How a session shows its time. It is only a way of looking: what counts is the time worked. */
export const timerModes = ['STOPWATCH', 'COUNTDOWN', 'POMODORO'] as const;
export type TimerMode = (typeof timerModes)[number];

export const toTimerMode = (value: string): TimerMode =>
  timerModes.find((mode) => mode === value) ?? 'STOPWATCH';

export type Timed = {
  timerMode: TimerMode;
  pomodoro: Pomodoro | null;
  plannedMinutes: number | null;
};

export type Reading = {
  /** The time to show largest. */
  ms: number;
  /** Whether `ms` is left, worked, or how far past the end it is. */
  kind: 'left' | 'worked' | 'over';
  /** Which part of the rounds it is, for a pomodoro. */
  phase: Phase | null;
};

/** What a session's timer says at `now`. */
export function readTimer(session: Timed, segments: readonly Segment[], now: number): Reading {
  const worked = activeMs(segments, now);
  if (session.timerMode === 'POMODORO' && session.pomodoro) {
    const phase = phaseOf(segments, session.pomodoro, now);
    return {
      ms: Math.abs(phase.leftMs),
      kind: phase.leftMs > 0 ? 'left' : 'over',
      phase,
    };
  }
  if (session.timerMode === 'COUNTDOWN' && session.plannedMinutes !== null) {
    const left = session.plannedMinutes * 60_000 - worked;
    return { ms: Math.abs(left), kind: left > 0 ? 'left' : 'over', phase: null };
  }
  return { ms: worked, kind: 'worked', phase: null };
}

/** Time left, rounded up, so that it starts at the full length and reaches `00:00` at the end. */
export const shownMs = ({ ms, kind }: Pick<Reading, 'ms' | 'kind'>) =>
  kind === 'left' ? Math.ceil(ms / 1000) * 1000 : ms;
