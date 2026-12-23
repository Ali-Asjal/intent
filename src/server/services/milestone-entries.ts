import { db } from '../db/client';

/**
 * Takes milestones off the calendar, for use in the transaction that deletes them. A changed day
 * of a repeat is skipped rather than deleted, which would bring the original day back.
 */
export function removeMilestoneEntries(userId: string, milestoneIds: string[]) {
  const where = { userId, milestoneId: { in: milestoneIds } };
  return [
    db().timeBlock.updateMany({
      where: { ...where, seriesId: { not: null } },
      data: { isSkipped: true, milestoneId: null },
    }),
    db().timeBlock.deleteMany({ where: { ...where, seriesId: null } }),
    db().blockSeries.deleteMany({ where }),
  ];
}
