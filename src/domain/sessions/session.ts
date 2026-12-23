/** The life of a focus session. Times are milliseconds since 1970, passed in by the caller. */

export const sessionStatuses = ['ACTIVE', 'PAUSED', 'COMPLETED', 'RECOVERED', 'DISCARDED'] as const;
export type SessionStatus = (typeof sessionStatuses)[number];

export const sessionActions = ['pause', 'resume', 'complete', 'recover', 'discard'] as const;
export type SessionAction = (typeof sessionActions)[number];

/** A stretch of work between pauses. `endedAt` is `null` while it is running. */
export type Segment = { startedAt: number; endedAt: number | null };

export type SessionState = {
  status: SessionStatus;
  startedAt: number;
  endedAt: number | null;
  segments: readonly Segment[];
};

const results: Record<SessionAction, SessionStatus> = {
  pause: 'PAUSED',
  resume: 'ACTIVE',
  complete: 'COMPLETED',
  // Closes a session that was interrupted, keeping the time it had.
  recover: 'RECOVERED',
  discard: 'DISCARDED',
};

const allowedFrom: Record<SessionAction, readonly SessionStatus[]> = {
  pause: ['ACTIVE'],
  resume: ['PAUSED'],
  complete: ['ACTIVE', 'PAUSED'],
  recover: ['ACTIVE', 'PAUSED'],
  discard: ['ACTIVE', 'PAUSED'],
};

export const isLive = (status: SessionStatus) => status === 'ACTIVE' || status === 'PAUSED';

/** Whether the session's time counts towards totals and history. */
export const isFinished = (status: SessionStatus) =>
  status === 'COMPLETED' || status === 'RECOVERED';

/**
 * When a session asked to end at `at` really ends, or `null` if that is before its last work
 * began, or for a paused one, ended. Never later than `now`.
 */
export function endTime(segments: readonly Segment[], at: number, now: number): number | null {
  const last = segments.at(-1);
  const earliest = last?.endedAt ?? last?.startedAt ?? now;
  return at < earliest ? null : Math.min(at, now);
}

export function startSession(at: number): SessionState {
  return {
    status: 'ACTIVE',
    startedAt: at,
    endedAt: null,
    segments: [{ startedAt: at, endedAt: null }],
  };
}

/**
 * The session after `action`, or `null` if it isn't allowed. Repeating the action that led to the
 * current status returns the session unchanged, so that a retried request does no harm.
 */
export function transition(
  session: SessionState,
  action: SessionAction,
  at: number,
): SessionState | null {
  const status = results[action];
  if (session.status === status) return session;
  if (!allowedFrom[action].includes(session.status)) return null;

  const closed = session.segments.map((segment) =>
    segment.endedAt === null
      ? // A clock that stepped backwards must not produce negative time.
        { ...segment, endedAt: Math.max(at, segment.startedAt) }
      : segment,
  );
  if (action === 'resume') {
    return { ...session, status, segments: [...closed, { startedAt: at, endedAt: null }] };
  }
  return { ...session, status, endedAt: isLive(status) ? null : at, segments: closed };
}
