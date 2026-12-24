'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useAccount } from '@/components/layout/account';
import { createCameraSource } from '@/media/capture/camera-source';
import { createRecorder, idle } from '@/media/capture/recorder';
import { createFrameStore } from '@/media/storage/frame-store';
import { send } from '../api-client';
import { useTodaySessions } from '../sessions/api';
import { useRenderQueue } from '../timelapse/timelapse-provider';
import { onSessionsAnnounced, RecorderContext } from './context';

/** How often to ask, while recording, whether another device has paused or ended the session. */
const checkEveryMs = 30_000;

/** Holds the camera above whichever workspace is open, in step with the running session. */
export function RecordingProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { id } = useAccount();
  const queue = useRenderQueue();
  const [recorder] = useState(() => {
    const store = createFrameStore(id);
    return createRecorder({
      store,
      source: createCameraSource(id, store),
      onSessionEnd: (sessionId) => {
        void queue.autoRender(sessionId);
      },
      onFirstFrame: (sessionId) => {
        // Only a note on the session, so recording goes on if it can't be sent.
        void send(`/sessions/${sessionId}`, 'PATCH', { captureMode: 'FRAMES' }).catch(() => null);
      },
    });
  });
  const { live, data } = useTodaySessions();
  const loaded = data !== undefined;
  const session =
    live?.status === 'ACTIVE' || live?.status === 'PAUSED'
      ? { id: live.id, status: live.status }
      : null;
  const follow = useEffectEvent(() => {
    if (loaded) void recorder.sync(session);
  });

  useEffect(() => {
    follow();
  }, [loaded, session?.id, session?.status]);

  const queryClient = useQueryClient();
  const recording = useSyncExternalStore(
    recorder.subscribe,
    () => recorder.getState().phase === 'recording',
    () => idle.phase === 'recording',
  );

  useEffect(() => {
    const check = () => void queryClient.invalidateQueries({ queryKey: ['sessions'] });
    const stopListening = onSessionsAnnounced(() => {
      check();
      follow();
    });
    // Another tab may have closed, leaving its recording to be picked up.
    const lookAgain = () => {
      follow();
    };
    window.addEventListener('focus', lookAgain);
    const timer = recording ? setInterval(check, checkEveryMs) : undefined;
    return () => {
      stopListening();
      window.removeEventListener('focus', lookAgain);
      clearInterval(timer);
    };
  }, [queryClient, recording]);

  // Leaving the app must not leave the camera on.
  useEffect(
    () => () => {
      void recorder.release();
    },
    [recorder],
  );

  return <RecorderContext value={recorder}>{children}</RecorderContext>;
}
