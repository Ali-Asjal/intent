import type { Block } from '@/contracts/blocks';
import type { GoalColor } from '@/domain/goals/goal';
import type { BlockKind } from '@/domain/schedule/blocks';
import { goalColorClasses } from '../goals/colors';

export const untitled = '(No title)';

/** A block on the calendar. One with a `sessionId` shows work that was done. */
export type CalendarBlock = Block & { sessionId?: string };

// Recorded work is tinted with a solid edge, so it can't be mistaken for a plan.
const recordedFills: Record<GoalColor, string> = {
  rose: 'border-rose-400 bg-rose-400/20',
  red: 'border-red-400 bg-red-400/20',
  orange: 'border-orange-400 bg-orange-400/20',
  amber: 'border-amber-400 bg-amber-400/20',
  green: 'border-green-400 bg-green-400/20',
  teal: 'border-teal-400 bg-teal-400/20',
  sky: 'border-sky-400 bg-sky-400/20',
  indigo: 'border-indigo-400 bg-indigo-400/20',
  violet: 'border-violet-400 bg-violet-400/20',
  slate: 'border-slate-400 bg-slate-400/20',
};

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

/** The colour chosen for a block, else its goal's, else its type's. */
export const shownColor = ({
  color,
  goalColor,
  kind,
}: Pick<Block, 'color' | 'goalColor' | 'kind'>): GoalColor =>
  color ?? goalColor ?? kindColors[kind];

/**
 * The background and text classes of a block: the colour chosen for it, else its goal's, else its
 * type's. A finished task is paler and struck through.
 */
export function fillOf({
  completed,
  sessionId,
  ...block
}: Pick<CalendarBlock, 'color' | 'goalColor' | 'kind' | 'completed' | 'sessionId'>) {
  const shown = shownColor(block);
  if (sessionId) return `border border-l-4 text-foreground ${recordedFills[shown]}`;
  return completed
    ? `${paleFills[shown]} text-neutral-700 line-through`
    : `${goalColorClasses[shown]} border-l-4 border-black/30 text-neutral-950`;
}
