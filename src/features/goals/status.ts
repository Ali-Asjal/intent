import type { GoalStatus } from '@/domain/goals/goal';

export const statusLabels: Record<GoalStatus, string> = {
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ACHIEVED: 'Completed',
  ARCHIVED: 'Archived',
};
