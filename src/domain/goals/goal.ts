export const goalStatuses = ['ACTIVE', 'PAUSED', 'ACHIEVED', 'ARCHIVED'] as const;
export type GoalStatus = (typeof goalStatuses)[number];

export const goalColors = ['indigo', 'teal', 'green', 'amber', 'rose', 'slate'] as const;
export type GoalColor = (typeof goalColors)[number];
