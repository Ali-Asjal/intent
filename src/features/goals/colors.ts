import type { GoalColor } from '@/domain/goals/goal';

export const colorLabels: Record<GoalColor, string> = {
  rose: 'Rose',
  red: 'Red',
  orange: 'Orange',
  amber: 'Amber',
  green: 'Green',
  teal: 'Teal',
  sky: 'Sky',
  indigo: 'Indigo',
  violet: 'Violet',
  slate: 'Slate',
};

// Written out in full so Tailwind can find the class names. The same shades are used for goals
// and for blocks on the calendar.
export const goalColorClasses: Record<GoalColor, string> = {
  rose: 'bg-goal-rose',
  red: 'bg-goal-red',
  orange: 'bg-goal-orange',
  amber: 'bg-goal-amber',
  green: 'bg-goal-green',
  teal: 'bg-goal-teal',
  sky: 'bg-goal-sky',
  indigo: 'bg-goal-indigo',
  violet: 'bg-goal-violet',
  slate: 'bg-goal-slate',
};
