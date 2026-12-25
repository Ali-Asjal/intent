import type { z } from 'zod';
import type { Session, startSessionSchema, UpdateSession } from '@/contracts/sessions';
import { toColor } from '@/domain/goals/goal';
import type { Pomodoro } from '@/domain/sessions/pomodoro';
import {
  endTime,
  isLive,
  startSession as newState,
  transition,
  type SessionAction,
  type SessionState,
} from '@/domain/sessions/session';
import { mostStretchesPerSession } from '@/domain/account/limits';
import { db, isDuplicate } from '../db/client';
import type { Prisma } from '../db/generated/prisma/client';
import { ensureOccurrenceBlock } from './blocks';
import { ConflictError, InvalidRequestError, NotFoundError } from './errors';
import { requireRoom } from './limits';
import { resolveLinks } from './links';

// Every function takes the signed-in user's ID and puts it in every query.

const withDetails = {
  goal: { select: { title: true, color: true, tag: true } },
  milestone: { select: { title: true } },
  segments: { orderBy: [{ startedAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.FocusSessionInclude;

type Row = Prisma.FocusSessionGetPayload<{ include: typeof withDetails }>;

/** The rounds of a pomodoro, or `null` for any other session. */
function roundsOf(row: Row): Pomodoro | null {
  const { focusMinutes, breakMinutes, longBreakMinutes, longBreakEvery } = row;
  if (
    row.timerMode !== 'POMODORO' ||
    focusMinutes === null ||
    breakMinutes === null ||
    longBreakMinutes === null ||
    longBreakEvery === null
  ) {
    return null;
  }
  return { focusMinutes, breakMinutes, longBreakMinutes, longBreakEvery };
}

function toSession(row: Row): Session {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    plannedMinutes: row.plannedMinutes,
    timerMode: row.timerMode,
    pomodoro: roundsOf(row),
    timeZone: row.timeZone,
    reflection: row.reflection,
    timeBlockId: row.timeBlockId,
    goalId: row.goalId,
    milestoneId: row.milestoneId,
    goalTitle: row.goal?.title ?? null,
    goalColor: toColor(row.goal?.color),
    milestoneTitle: row.milestone?.title ?? null,
    tag: row.goal ? row.goal.tag : row.tag,
    segments: row.segments.map((segment) => ({
      startedAt: segment.startedAt.toISOString(),
      endedAt: segment.endedAt?.toISOString() ?? null,
    })),
  };
}

const find = (userId: string, id: string) =>
  db().focusSession.findFirst({ where: { id, userId }, include: withDetails });

async function requireSession(userId: string, id: string) {
  const row = await find(userId, id);
  if (!row) throw new NotFoundError();
  return row;
}

export async function listSessions(userId: string, since?: string): Promise<Session[]> {
  const rows = await db().focusSession.findMany({
    where: {
      userId,
      status: { not: 'DISCARDED' },
      ...(since ? { OR: [{ endedAt: null }, { endedAt: { gte: new Date(since) } }] } : {}),
    },
    include: withDetails,
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(toSession);
}

const alreadyRunning = 'You already have a session running. Finish or discard it first.';

const hasLiveSession = async (userId: string) =>
  (await db().focusSession.count({ where: { userId, status: { in: ['ACTIVE', 'PAUSED'] } } })) > 0;

type StartInput = z.output<typeof startSessionSchema>;

/** What the new session is about: the block it is on, or what the request says. */
async function describe(userId: string, input: StartInput) {
  const block =
    input.occurrence !== null
      ? await ensureOccurrenceBlock(userId, input.occurrence.seriesId, input.occurrence.date)
      : null;
  const timeBlockId = block?.id ?? input.timeBlockId;

  if (timeBlockId !== null) {
    const row = await db().timeBlock.findFirst({
      where: { id: timeBlockId, userId, isSkipped: false },
      include: { milestone: { select: { title: true } } },
    });
    if (!row) throw new NotFoundError();
    // A task is its milestone, so it takes that title.
    const title = row.kind === 'TASK' ? (row.milestone?.title ?? row.title) : row.title;
    return {
      title: input.title || title,
      timeBlockId,
      goalId: row.goalId,
      milestoneId: row.milestoneId,
      plannedMinutes: input.plannedMinutes ?? row.durationMin,
    };
  }

  const links = await resolveLinks(
    db(),
    userId,
    { goalId: null, milestoneId: null },
    { goalId: input.goalId ?? undefined, milestoneId: input.milestoneId ?? undefined },
  );
  return {
    title: input.title || (await nameOf(userId, links)),
    timeBlockId: null,
    ...links,
    plannedMinutes: input.plannedMinutes,
  };
}

async function nameOf(
  userId: string,
  { goalId, milestoneId }: { goalId: string | null; milestoneId: string | null },
) {
  const named = milestoneId
    ? await db().milestone.findFirst({
        where: { id: milestoneId, userId },
        select: { title: true },
      })
    : goalId
      ? await db().goal.findFirst({ where: { id: goalId, userId }, select: { title: true } })
      : null;
  return named?.title ?? 'Focus session';
}

/** Starts a session, or returns the one already started by this request. */
export async function startSession(
  userId: string,
  input: StartInput,
): Promise<{ session: Session; created: boolean }> {
  const existing = await find(userId, input.id);
  if (existing) return { session: toSession(existing), created: false };

  // Checked before a day of a repeat is saved for the session. The database has the last word.
  if (await hasLiveSession(userId)) throw new ConflictError(alreadyRunning);

  await requireRoom(db(), userId, 'sessions');
  const about = await describe(userId, input);
  if (input.timerMode === 'COUNTDOWN' && about.plannedMinutes === null) {
    throw new InvalidRequestError('Choose how long to count down from.');
  }
  const now = new Date();
  const state = newState(now.getTime());
  try {
    await db().focusSession.create({
      data: {
        ...about,
        ...input.pomodoro,
        timerMode: input.timerMode,
        tag: about.goalId === null ? input.tag : null,
        id: input.id,
        userId,
        timeZone: input.timeZone,
        status: state.status,
        startedAt: now,
        segments: { create: { startedAt: now } },
      },
    });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Either this request arrived twice at once, or another session started first.
    const twin = await find(userId, input.id);
    if (twin) return { session: toSession(twin), created: false };
    if (await hasLiveSession(userId)) throw new ConflictError(alreadyRunning);
    // The ID is someone else's.
    throw new NotFoundError();
  }
  return { session: toSession(await requireSession(userId, input.id)), created: true };
}

const stateOf = (row: Row): SessionState => ({
  status: row.status,
  startedAt: row.startedAt.getTime(),
  endedAt: row.endedAt?.getTime() ?? null,
  segments: row.segments.map((segment) => ({
    startedAt: segment.startedAt.getTime(),
    endedAt: segment.endedAt?.getTime() ?? null,
  })),
});

/**
 * Pauses, resumes or ends a session, now or when `endedAt` says the work stopped. Sending the same
 * action again changes nothing.
 */
export async function changeSession(
  userId: string,
  id: string,
  action: SessionAction,
  { reflection, endedAt }: { reflection?: string | null; endedAt?: string } = {},
): Promise<Session> {
  const row = await requireSession(userId, id);
  const current = stateOf(row);
  const now = Date.now();
  // The browser may say when the work stopped, but only between its last start and now.
  const at = endedAt === undefined ? now : endTime(current.segments, Date.parse(endedAt), now);
  if (at === null && isLive(row.status)) {
    throw new InvalidRequestError(
      action === 'pause'
        ? 'A session cannot pause before its last work began.'
        : 'A session cannot end before its last work began.',
    );
  }
  const next = transition(current, action, at ?? now);
  if (!next) throw new ConflictError('This session has already moved on. Reload to see it.');
  if (next === current) return toSession(row);
  if (action === 'resume' && current.segments.length >= mostStretchesPerSession) {
    throw new ConflictError(
      'This session has been paused too many times. Finish it and start another.',
    );
  }

  await db().$transaction(async (tx) => {
    // Only if nothing has changed it since it was read. This also locks the row until the end.
    const claimed = await tx.focusSession.updateMany({
      where: { id, userId, status: current.status },
      data: {
        status: next.status,
        endedAt: next.endedAt === null ? null : new Date(next.endedAt),
        reflection: reflection === undefined ? undefined : reflection || null,
      },
    });
    if (claimed.count === 0) {
      throw new ConflictError('This session changed at the same moment. Try again.');
    }
    const open = next.segments.at(-1);
    if (action === 'resume' && open) {
      await tx.sessionSegment.create({
        data: { focusSessionId: id, startedAt: new Date(open.startedAt) },
      });
    } else {
      await tx.sessionSegment.updateMany({
        where: { focusSessionId: id, focusSession: { userId }, endedAt: null },
        data: { endedAt: new Date(open?.endedAt ?? Date.now()) },
      });
    }
  });
  return toSession(await requireSession(userId, id));
}

/** Renames a session, moves it to another goal or block, or rewrites its note. */
export async function updateSession(
  userId: string,
  id: string,
  { title, goalId, tag, reflection, timeBlockId, occurrence, captureMode }: UpdateSession,
): Promise<Session> {
  const row = await requireSession(userId, id);
  if (row.status === 'DISCARDED') throw new InvalidRequestError('This session was discarded.');
  const block = await blockFor(userId, { timeBlockId, occurrence });
  // A session without a goal takes the one of the block it is put on.
  const links =
    block && goalId === undefined && row.goalId === null
      ? { goalId: block.goalId, milestoneId: block.milestoneId }
      : await resolveLinks(db(), userId, row, { goalId });
  await db().focusSession.updateMany({
    where: { id, userId },
    data: {
      ...links,
      timeBlockId: block === null ? null : block?.id,
      title,
      tag,
      captureMode,
      reflection: reflection === undefined ? undefined : reflection || null,
    },
  });
  return toSession(await requireSession(userId, id));
}

/** The block a change names: `null` for none, `undefined` if it doesn't say. */
async function blockFor(
  userId: string,
  { timeBlockId, occurrence }: Pick<UpdateSession, 'timeBlockId' | 'occurrence'>,
) {
  const id = occurrence
    ? (await ensureOccurrenceBlock(userId, occurrence.seriesId, occurrence.date)).id
    : timeBlockId;
  if (id === undefined || id === null) return id;
  const block = await db().timeBlock.findFirst({
    where: { id, userId, isSkipped: false },
    select: { id: true, goalId: true, milestoneId: true },
  });
  if (!block) throw new NotFoundError();
  return block;
}

/** Removes a finished session for good, with its segments. */
export async function deleteSession(userId: string, id: string) {
  const row = await requireSession(userId, id);
  if (isLive(row.status)) {
    throw new ConflictError('Finish or discard the session before deleting it.');
  }
  await db().focusSession.deleteMany({ where: { id, userId } });
}
