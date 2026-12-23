import type { Block } from '@/contracts/blocks';
import type { GoalColor } from '@/domain/goals/goal';
import type { BlockKind } from '@/domain/schedule/blocks';
import { goalColorClasses } from '../goals/colors';

export const untitled = '(No title)';

export const kindLabels: Record<BlockKind, string> = {
  EVENT: 'Event',
  TASK: 'Task',
  DEEP_WORK: 'Deep work',
};

// Solid fills with near-black text, which stays readable in both themes. The pale ones are for
// finished tasks.
const paleFills: Record<GoalColor, string> = {
  rose: 'bg-rose-200',
  red: 'bg-red-200',
  orange: 'bg-orange-200',
  amber: 'bg-amber-200',
  green: 'bg-green-200',
  teal: 'bg-teal-200',
  sky: 'bg-sky-200',
  indigo: 'bg-indigo-200',
  violet: 'bg-violet-200',
  slate: 'bg-slate-200',
};

export const kindColors: Record<BlockKind, GoalColor> = {
  EVENT: 'sky',
  TASK: 'indigo',
  DEEP_WORK: 'violet',
};

/**
 * The background and text classes of a block: the colour chosen for it, else its goal's, else its
 * type's. A finished task is paler and struck through.
 */
export function fillOf({ color, goalColor, kind, completed }: Block) {
  const shown = color ?? goalColor ?? kindColors[kind];
  return completed
    ? `${paleFills[shown]} text-neutral-700 line-through`
    : `${goalColorClasses[shown]} text-neutral-950`;
}
