'use client';

import { useStoredFlag, useStoredText } from '@/components/layout/browser-state';
import { readLength } from '@/domain/sessions/length';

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
