export const goalStatuses = ['ACTIVE', 'PAUSED', 'ACHIEVED', 'ARCHIVED'] as const;
export type GoalStatus = (typeof goalStatuses)[number];

/** The one palette for goals and calendar blocks, in the order it is offered. */
export const goalColors = [
  'rose',
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'sky',
  'indigo',
  'violet',
  'slate',
] as const;
export type GoalColor = (typeof goalColors)[number];

/** A stored value as a colour, or `null` if it isn't one. */
export const toColor = (value: string | null | undefined): GoalColor | null =>
  goalColors.find((color) => color === value) ?? null;
