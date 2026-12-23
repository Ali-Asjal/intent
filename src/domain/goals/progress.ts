export type Progress = { completed: number; total: number };

/** `null` when there are no milestones, because 0% would read as no progress at all. */
export function milestoneProgress(
  milestones: readonly { completedAt: string | null }[],
): Progress | null {
  if (milestones.length === 0) return null;
  const completed = milestones.filter((milestone) => milestone.completedAt !== null).length;
  return { completed, total: milestones.length };
}
