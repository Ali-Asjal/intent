'use client';

import { useStoredChoice, useStoredFlag, useStoredText } from '@/components/layout/browser-state';
import { readLength } from '@/domain/sessions/length';
import { readPomodoro, writePomodoro, type Pomodoro } from '@/domain/sessions/pomodoro';
import { timerModes } from '@/domain/sessions/timer';

/** The length a new session is offered. `0` runs until it is finished. */
export function useSessionLength() {
  const [stored, setStored] = useStoredText('intent:session-length');
  const setLength = (minutes: number) => {
    setStored(String(minutes));
  };
  return [readLength(stored), setLength] as const;
}

export function useShowSessions() {
  return useStoredFlag('intent:show-sessions', true);
}

/** The way of timing that was chosen last, which a new session starts with. */
export function useTimerMode() {
  return useStoredChoice('intent:timer', timerModes, 'STOPWATCH');
}

export function usePomodoro() {
  const [stored, setStored] = useStoredText('intent:pomodoro');
  const setPomodoro = (pomodoro: Pomodoro) => {
    setStored(writePomodoro(pomodoro));
  };
  return [readPomodoro(stored), setPomodoro] as const;
}

/** Whether the next round of a pomodoro begins by itself after a break. */
export function useAutoRounds() {
  return useStoredFlag('intent:auto-rounds', true);
}

export function useTimerSound() {
  return useStoredFlag('intent:timer-sound', true);
}
