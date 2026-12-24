export type GoalTime = { goalId: string | null; ms: number };

/** Focused time for each goal, the most first. `null` gathers the sessions without one. */
export function timeByGoal(sessions: readonly { goalId: string | null; ms: number }[]): GoalTime[] {
  const totals = new Map<string | null, number>();
  for (const { goalId, ms } of sessions) totals.set(goalId, (totals.get(goalId) ?? 0) + ms);
  return [...totals].map(([goalId, ms]) => ({ goalId, ms })).sort((a, b) => b.ms - a.ms);
}
