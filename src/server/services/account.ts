import type { AccountExport } from '@/contracts/account';
import { db } from '../db/client';
import type { BlockSeries, TimeBlock } from '../db/generated/prisma/client';
import { toLocalDate } from './dates';
import { NotFoundError } from './errors';
import { listGoals } from './goals';
import { listSessions } from './sessions';
import { listTimelapses } from './timelapses';

const contentOf = (row: TimeBlock | BlockSeries) => ({
  id: row.id,
  title: row.title,
  notes: row.notes,
  kind: row.kind,
  startMinute: row.startMinute,
  durationMin: row.durationMin,
  goalId: row.goalId,
  milestoneId: row.milestoneId,
});

export async function exportAccount(userId: string): Promise<AccountExport> {
  const user = await db().user.findUnique({
    where: { id: userId },
    select: { name: true, email: true, createdAt: true },
  });
  if (!user) throw new NotFoundError();
  const [goals, blocks, repeats, sessions, timelapses] = await Promise.all([
    listGoals(userId),
    db().timeBlock.findMany({ where: { userId }, orderBy: [{ localDate: 'asc' }, { id: 'asc' }] }),
    db().blockSeries.findMany({ where: { userId }, orderBy: [{ startsOn: 'asc' }, { id: 'asc' }] }),
    listSessions(userId),
    listTimelapses(userId),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    account: { ...user, createdAt: user.createdAt.toISOString() },
    goals,
    blocks: blocks.map((row) => ({
      ...contentOf(row),
      date: toLocalDate(row.localDate),
      endDate: row.endDate && toLocalDate(row.endDate),
      isImportant: row.isImportant,
      repeatId: row.seriesId,
      isSkipped: row.isSkipped,
    })),
    repeats: repeats.map((row) => ({
      ...contentOf(row),
      weekdays: row.weekdays,
      startsOn: toLocalDate(row.startsOn),
      endsOn: row.endsOn && toLocalDate(row.endsOn),
    })),
    sessions,
    timelapses,
  };
}

/** Deletes the account for good. The database removes everything that belongs to it. */
export async function deleteAccount(userId: string) {
  await db().user.deleteMany({ where: { id: userId } });
}

const day = 24 * 60 * 60_000;

/**
 * Deletes guests a day after they arrived, with everything they made, and what sign-in keeps for
 * no longer than it needs: expired sign-ins, and the addresses counted for rate limits.
 */
export async function cleanUp(now = new Date()) {
  const yesterday = new Date(now.getTime() - day);
  const guests = await db().user.deleteMany({
    where: { isAnonymous: true, createdAt: { lt: yesterday } },
  });
  await db().session.deleteMany({ where: { expiresAt: { lt: now } } });
  await db().verification.deleteMany({ where: { expiresAt: { lt: now } } });
  await db().rateLimit.deleteMany({ where: { lastRequest: { lt: BigInt(yesterday.getTime()) } } });
  return { guests: guests.count };
}
