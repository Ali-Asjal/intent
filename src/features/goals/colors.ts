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
  rose: 'bg-rose-400',
  red: 'bg-red-400',
  orange: 'bg-orange-400',
  amber: 'bg-amber-400',
  green: 'bg-green-400',
  teal: 'bg-teal-400',
  sky: 'bg-sky-400',
  indigo: 'bg-indigo-400',
  violet: 'bg-violet-400',
  slate: 'bg-slate-400',
};

export const goalBorderClasses: Record<GoalColor, string> = {
  rose: 'border-rose-400',
  red: 'border-red-400',
  orange: 'border-orange-400',
  amber: 'border-amber-400',
  green: 'border-green-400',
  teal: 'border-teal-400',
  sky: 'border-sky-400',
  indigo: 'border-indigo-400',
  violet: 'border-violet-400',
  slate: 'border-slate-400',
};
