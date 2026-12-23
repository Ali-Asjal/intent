import type { Block } from '@/contracts/blocks';
import type { BlockKind } from '@/domain/schedule/blocks';
import type { GoalColor } from '@/domain/goals/goal';

export const untitled = '(No title)';

export const kindLabels: Record<BlockKind, string> = {
  EVENT: 'Event',
  TASK: 'Task',
  DEEP_WORK: 'Deep work',
};

// Solid fills with near-black text, which stays readable in both themes. A linked goal's colour
// wins over the colour of the type.
const goalFills: Record<GoalColor, [string, string]> = {
  indigo: ['bg-indigo-400', 'bg-indigo-200'],
  teal: ['bg-teal-400', 'bg-teal-200'],
  green: ['bg-green-400', 'bg-green-200'],
  amber: ['bg-amber-400', 'bg-amber-200'],
  rose: ['bg-rose-400', 'bg-rose-200'],
  slate: ['bg-slate-400', 'bg-slate-200'],
};

const kindFills: Record<BlockKind, [string, string]> = {
  EVENT: ['bg-sky-400', 'bg-sky-200'],
  TASK: ['bg-indigo-400', 'bg-indigo-200'],
  DEEP_WORK: ['bg-violet-400', 'bg-violet-200'],
};

/** The background and text classes of a block. A finished task is paler and struck through. */
export function fillOf({ color, kind, completed }: Block) {
  const [solid, pale] = color ? goalFills[color] : kindFills[kind];
  return completed ? `${pale} text-neutral-700 line-through` : `${solid} text-neutral-950`;
}
