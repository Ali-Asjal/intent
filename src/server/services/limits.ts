import { changesPerMinute, mostMilestonesPerGoal, mostPerAccount } from '@/domain/account/limits';
import { db, type Database } from '../db/client';
import { attemptLimit } from '../env';
import { ConflictError } from './errors';

const names = {
  goals: 'goals',
  milestones: 'milestones',
  blocks: 'calendar entries',
  repeats: 'repeating entries',
  sessions: 'sessions',
  timelapses: 'timelapses',
} as const;

type Kind = keyof typeof mostPerAccount;

const counts: Record<Kind, (tx: Database, userId: string) => Promise<number>> = {
  goals: (tx, userId) => tx.goal.count({ where: { userId } }),
  milestones: (tx, userId) => tx.milestone.count({ where: { userId } }),
  blocks: (tx, userId) => tx.timeBlock.count({ where: { userId } }),
  repeats: (tx, userId) => tx.blockSeries.count({ where: { userId } }),
  sessions: (tx, userId) => tx.focusSession.count({ where: { userId } }),
  timelapses: (tx, userId) => tx.timelapse.count({ where: { userId } }),
};

/**
 * Refuses to add to what an account already has as much of as it can keep. Requests arriving at
 * once can pass it by a few, which the limit on how often bounds.
 */
export async function requireRoom(tx: Database, userId: string, kind: Kind) {
  if ((await counts[kind](tx, userId)) >= mostPerAccount[kind]) {
    throw new ConflictError(
      `You have reached the limit of ${String(mostPerAccount[kind])} ${names[kind]}. Delete some to add more.`,
    );
  }
}

export async function requireRoomForMilestone(tx: Database, userId: string, goalId: string) {
  await requireRoom(tx, userId, 'milestones');
  if ((await tx.milestone.count({ where: { userId, goalId } })) >= mostMilestonesPerGoal) {
    throw new ConflictError(
      `A goal can have up to ${String(mostMilestonesPerGoal)} milestones. Delete some to add more.`,
    );
  }
}

const minute = 60_000;

/**
 * Counts a change against the account. Returns how many seconds to wait if it is one too many, and
 * otherwise null. Counted in the database, because serverless instances don't share memory.
 */
export async function countChange(userId: string, now = Date.now()): Promise<number | null> {
  const key = `api:${userId}`;
  const expired = now - minute;
  // One statement, so that requests arriving together are each counted. `lastRequest` holds when
  // the minute began, and the daily clean-up removes old rows.
  const [row] = await db().$queryRaw<{ count: number; lastRequest: bigint }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${crypto.randomUUID()}, ${key}, 1, ${now}::bigint)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."lastRequest" <= ${expired}::bigint
        THEN 1 ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN "RateLimit"."lastRequest" <= ${expired}::bigint
        THEN ${now}::bigint ELSE "RateLimit"."lastRequest" END
    RETURNING "count", "lastRequest"`;
  if (!row || row.count <= attemptLimit('API_CHANGE_LIMIT', changesPerMinute)) return null;
  return Math.max(1, Math.ceil((Number(row.lastRequest) + minute - now) / 1000));
}
