'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useAccount } from '@/components/layout/account';
import { sessionListSchema } from '@/contracts/sessions';
import { webRenderer } from '@/media/render/web-renderer';
import { createFrameStore } from '@/media/storage/frame-store';
import { refresh, send } from '../api-client';
import { createRenderQueue, type Job, type RenderQueue } from './render-queue';
import { tidyFootage } from './sync';

const QueueContext = createContext<RenderQueue | null>(null);

async function findSession(sessionId: string) {
  const response = await send('/sessions');
  const { sessions } = sessionListSchema.parse(await response.json());
  return sessions.find((session) => session.id === sessionId) ?? null;
}

export function TimelapseProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { id } = useAccount();
  const queryClient = useQueryClient();
  const [store] = useState(() => createFrameStore(id));
  const [queue] = useState(() =>
    createRenderQueue({
      ownerId: id,
      store,
      renderer: webRenderer,
      findSession,
      onSaved: async () => {
        // The clip is safe here already. Its details are sent on the next visit if this fails.
        await tidyFootage(store).catch(() => null);
        await refresh(queryClient, ['footage', 'timelapses']);
      },
    }),
  );

  useEffect(() => {
    void tidyFootage(store)
      .then(() => refresh(queryClient, ['footage', 'timelapses']))
      // Offline, or storage is blocked. It is tried again on the next visit.
      .catch(() => null);
  }, [store, queryClient]);

  return <QueueContext value={queue}>{children}</QueueContext>;
}

export function useRenderQueue() {
  const queue = use(QueueContext);
  if (!queue) throw new Error('useRenderQueue needs a TimelapseProvider.');
  return queue;
}

const none: ReadonlyMap<string, Job> = new Map();

export function useRenderJob(sessionId: string) {
  const queue = useRenderQueue();
  return useSyncExternalStore(queue.subscribe, queue.getState, () => none).get(sessionId) ?? null;
}
