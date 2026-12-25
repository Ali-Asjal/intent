import { timelapseSchema, type CreateTimelapse, type Timelapse } from '@/contracts/timelapses';
import { isFinished } from '@/domain/sessions/session';
import { db, isDuplicate } from '../db/client';
import type { Timelapse as Row } from '../db/generated/prisma/client';
import { InvalidRequestError, NotFoundError } from './errors';
import { requireRoom } from './limits';

// Every function takes the signed-in user's ID and puts it in every query.

// The schema drops the owner's ID.
const toTimelapse = (row: Row): Timelapse =>
  timelapseSchema.parse({ ...row, createdAt: row.createdAt.toISOString() });

export async function listTimelapses(userId: string): Promise<Timelapse[]> {
  const rows = await db().timelapse.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(toTimelapse);
}

const find = (userId: string, id: string) => db().timelapse.findFirst({ where: { id, userId } });

/** Notes a video made in the browser, or returns the note this request already made. */
export async function createTimelapse(
  userId: string,
  input: CreateTimelapse,
): Promise<{ timelapse: Timelapse; created: boolean }> {
  const existing = await find(userId, input.id);
  if (existing) return { timelapse: toTimelapse(existing), created: false };

  const session = await db().focusSession.findFirst({
    where: { id: input.focusSessionId, userId },
    select: { status: true },
  });
  if (!session) throw new NotFoundError();
  if (!isFinished(session.status)) {
    throw new InvalidRequestError('Only a finished session has a timelapse.');
  }
  await requireRoom(db(), userId, 'timelapses');
  try {
    const row = await db().timelapse.create({ data: { ...input, userId } });
    return { timelapse: toTimelapse(row), created: true };
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Either this request arrived twice at once, or the ID is someone else's.
    const twin = await find(userId, input.id);
    if (!twin) throw new NotFoundError();
    return { timelapse: toTimelapse(twin), created: false };
  }
}

export async function deleteTimelapse(userId: string, id: string) {
  const { count } = await db().timelapse.deleteMany({ where: { id, userId } });
  if (count === 0) throw new NotFoundError();
}
