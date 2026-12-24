'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useAccount } from '@/components/layout/account';
import {
  sessionListSchema,
  sessionResponseSchema,
  type Session,
  type StartSession,
  type UpdateSession,
} from '@/contracts/sessions';
import { isLive, type Segment } from '@/domain/sessions/session';
import { announceSessions, useRecorder } from '../recording/context';
import { useNow } from '../schedule/use-now';
import { refresh, send } from '../api-client';

/**
 * Sessions that are running or ended since `since`, or all of them when it is `undefined`.
 * `null` waits, for when the date is not known yet.
 */
export function useSessions(since: string | null | undefined) {
  const { id } = useAccount();
  return useQuery({
    queryKey: ['sessions', id, since ?? 'all'],
    enabled: since !== null,
    // So the running session doesn't blink out when the day or period changes.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await send(since ? `/sessions?since=${since}` : '/sessions');
      const { sessions, now } = sessionListSchema.parse(await response.json());
      // How far this browser's clock is behind the server's.
      return { sessions, offset: Date.parse(now) - Date.now() };
    },
  });
}

/** The start of today where the visitor is, or `null` until the browser says. */
export function useTodayStart() {
  const now = useNow();
  return now && new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Today's sessions and whichever one is running. */
export function useTodaySessions() {
  const today = useTodayStart();
  const query = useSessions(today?.toISOString() ?? null);
  const live = query.data?.sessions.find((session) => isLive(session.status)) ?? null;
  return { ...query, today, live };
}

export const segmentsOf = (session: Session): Segment[] =>
  session.segments.map((segment) => ({
    startedAt: Date.parse(segment.startedAt),
    endedAt: segment.endedAt === null ? null : Date.parse(segment.endedAt),
  }));

// Sent again only if it never arrived. Every session request is safe to repeat.
const retry = (failures: number, error: Error) => error instanceof TypeError && failures < 2;

const readSession = async (response: Response) =>
  sessionResponseSchema.parse(await response.json()).session;

type SessionList = { sessions: Session[]; offset: number };

/** Puts the server's reply into every list, so that it shows without asking again. */
async function showSession(queryClient: QueryClient, userId: string, session: Session) {
  const queryKey = ['sessions', userId];
  // A fetch from before this would put the old state back.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueriesData<SessionList>({ queryKey }, (list) => {
    if (!list) return undefined;
    const others = list.sessions.filter((one) => one.id !== session.id);
    if (session.status === 'DISCARDED') return { ...list, sessions: others };
    const sessions = [session, ...others].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return { ...list, sessions };
  });
}

export function useStartMutation(onStarted: () => void) {
  const queryClient = useQueryClient();
  const { id } = useAccount();
  const recorder = useRecorder();
  return useMutation({
    mutationFn: async (request: StartSession & { record: boolean }) => {
      // Whether to record stays in the browser.
      const input: StartSession & { record?: boolean } = { ...request };
      delete input.record;
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      return readSession(await send('/sessions', 'POST', { ...input, timeZone }));
    },
    retry,
    onSuccess: async (session, { record }) => {
      if (record) void recorder.recordWhenStarted(session.id);
      await showSession(queryClient, id, session);
      onStarted();
    },
    // Not waited for. Blocks too, because a day of a repeat becomes a block of its own.
    onSettled: () => {
      announceSessions();
      void refresh(queryClient, ['sessions', 'blocks']);
    },
  });
}

export type SessionChange =
  | { action: 'resume' | 'discard' }
  /** `endedAt` is when a round ended, if that was before now. */
  | { action: 'pause'; endedAt?: string }
  /** `endedAt` is when the work stopped, if that was before now. */
  | { action: 'complete'; reflection?: string; endedAt?: string }
  /** Ends a session whose recording was interrupted, when it stopped. */
  | { action: 'recover'; endedAt: string }
  | { action: 'note'; reflection: string };

/** `onFinished` is called even if what asked has gone by then, as the focus view has. */
export function useSessionChange(sessionId: string, onFinished?: (session: Session) => void) {
  const queryClient = useQueryClient();
  const { id } = useAccount();
  const recorder = useRecorder();
  return useMutation({
    // One at a time, so that an older note can never land after a newer one.
    scope: { id: `session:${sessionId}` },
    mutationFn: async (change: SessionChange) => {
      const path = `/sessions/${sessionId}`;
      if (change.action === 'note') {
        const body = { reflection: change.reflection };
        return readSession(await send(path, 'PATCH', body, { keepalive: true }));
      }
      const body =
        change.action === 'complete'
          ? { reflection: change.reflection, endedAt: change.endedAt }
          : change.action === 'recover' || (change.action === 'pause' && change.endedAt)
            ? { endedAt: change.endedAt }
            : undefined;
      return readSession(await send(`${path}/${change.action}`, 'POST', body, { keepalive: true }));
    },
    retry,
    onSuccess: async (session) => {
      // A discarded session's footage goes with it.
      if (session.status === 'DISCARDED') await recorder.remove(session.id);
      await showSession(queryClient, id, session);
      onFinished?.(session);
    },
    onSettled: () => {
      announceSessions();
      void refresh(queryClient, ['sessions']);
    },
  });
}

/** Edits or deletes a session from the history. `null` deletes it. */
export function useSessionEdit(sessionId: string) {
  const queryClient = useQueryClient();
  const recorder = useRecorder();
  return useMutation({
    mutationFn: (changes: UpdateSession | null) =>
      changes
        ? send(`/sessions/${sessionId}`, 'PATCH', changes)
        : send(`/sessions/${sessionId}`, 'DELETE'),
    onSuccess: async (_, changes) => {
      if (changes === null) await recorder.remove(sessionId);
    },
    // Blocks too, because a day of a repeat becomes a block of its own when it is linked.
    onSettled: () => refresh(queryClient, ['sessions', 'blocks', 'footage', 'timelapses']),
  });
}
