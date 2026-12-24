'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useAccount } from '@/components/layout/account';
import { timelapseListSchema } from '@/contracts/timelapses';
import type { Edit } from '@/domain/timelapse/edit';
import { createFrameStore, type Capture, type Render } from '@/media/storage/frame-store';
import { refresh, send } from '../api-client';
import { tidyFootage } from './sync';

function useStore() {
  const { id } = useAccount();
  return useMemo(() => createFrameStore(id), [id]);
}

export type Footage = { captures: Capture[]; renders: Render[] };

/** The frames and clips this browser holds for the account. Works offline. */
export function useFootage() {
  const store = useStore();
  const { id } = useAccount();
  return useQuery({
    queryKey: ['footage', id],
    networkMode: 'always',
    staleTime: 0,
    queryFn: async (): Promise<Footage> => ({
      captures: await store.list(),
      renders: await store.renders(),
    }),
  });
}

/** Details of every clip made by the account, wherever it is. */
export function useTimelapses() {
  const { id } = useAccount();
  return useQuery({
    queryKey: ['timelapses', id],
    queryFn: async () => {
      const response = await send('/timelapses');
      return timelapseListSchema.parse(await response.json()).timelapses;
    },
  });
}

export function useFrameBytes(capture: Capture | null) {
  const store = useStore();
  return useQuery({
    queryKey: ['footage', 'bytes', capture?.sessionId, capture?.frameCount],
    networkMode: 'always',
    enabled: capture !== null,
    queryFn: () => store.frameBytes(capture?.sessionId ?? ''),
  });
}

/** Keeps a session's edits in this browser as they are made. */
export function useSaveEdit(sessionId: string) {
  const store = useStore();
  const { id } = useAccount();
  const queryClient = useQueryClient();
  return (edit: Edit) => {
    queryClient.setQueryData<Footage>(
      ['footage', id],
      (footage) =>
        footage && {
          ...footage,
          captures: footage.captures.map((one) =>
            one.sessionId === sessionId ? { ...one, edit } : one,
          ),
        },
    );
    // If it can't be written, the edit still shows and downloads.
    store.setEdit(sessionId, edit).catch(() => null);
  };
}

/** Deletes a session's raw frames, or all of its footage. */
export function useCleanUp() {
  const store = useStore();
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ sessionId, all }: { sessionId: string; all: boolean }) => {
      if (!all) {
        await store.removeFrames(sessionId);
        return;
      }
      await store.remove(sessionId);
      // If this can't be sent, the next visit sees the file has gone and sends it.
      await tidyFootage(store).catch(() => null);
    },
    onSettled: () => refresh(queryClient, ['footage', 'timelapses']),
  });
}

/** An address for a file held in memory, let go of when it is no longer shown. */
export function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const made = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be made and revoked together
    setUrl(made);
    return () => {
      URL.revokeObjectURL(made);
      setUrl(null);
    };
  }, [blob]);
  return url;
}

/** A picture to recognise a session by: its clip's poster, or else its middle frame. */
export function usePoster(sessionId: string, poster: Blob | null, frameCount: number) {
  const store = useStore();
  // The first one is kept, because reading storage again gives a new copy of the same picture.
  const [known] = useState(poster);
  const wanted = known === null && frameCount > 0;
  const { data } = useQuery({
    queryKey: ['footage', 'still', sessionId],
    networkMode: 'always',
    staleTime: Infinity,
    enabled: wanted,
    queryFn: async () => {
      const keys = await store.frameKeys(sessionId);
      const key = keys[Math.floor(keys.length / 2)];
      return key === undefined ? null : ((await store.frame(sessionId, key))?.image ?? null);
    },
  });
  return useObjectUrl(known ?? (wanted ? (data ?? null) : null));
}
