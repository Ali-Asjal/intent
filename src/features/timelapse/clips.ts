'use client';

import { useFootage, useTimelapses } from './api';
import { deviceId } from './sync';

/** What this browser and the account know about each session's footage. */
export function useClips() {
  const footage = useFootage();
  const noted = useTimelapses();
  const captures = new Map(footage.data?.captures.map((one) => [one.sessionId, one]));
  // They come newest first, so the current one is put in last.
  const renders = new Map(footage.data?.renders.toReversed().map((one) => [one.sessionId, one]));
  const here = footage.data ? deviceId() : null;
  const elsewhere = new Set(
    (noted.data ?? []).filter((one) => one.deviceId !== here).map((one) => one.focusSessionId),
  );
  return {
    isPending: footage.isPending,
    error: footage.error,
    of: (sessionId: string) => {
      const clip = renders.get(sessionId) ?? null;
      return {
        clip,
        capture: captures.get(sessionId) ?? null,
        elsewhere: clip === null && elsewhere.has(sessionId),
      };
    },
  };
}

export type Clips = ReturnType<typeof useClips>;
export type SessionFootage = ReturnType<Clips['of']>;
