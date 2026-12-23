import type { Block } from '@/contracts/blocks';
import type { BlockColor, BlockKind } from '@/domain/schedule/blocks';

export const untitled = '(No title)';

export const kindLabels: Record<BlockKind, string> = {
  EVENT: 'Event',
  TASK: 'Task',
  DEEP_WORK: 'Deep work',
};

export const colorLabels: Record<BlockColor, string> = {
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

// Solid fills with near-black text, which stays readable in both themes. The second is for
// finished tasks. Written out in full so Tailwind can find the class names.
export const colorFills: Record<BlockColor, [string, string]> = {
  rose: ['bg-rose-400', 'bg-rose-200'],
  red: ['bg-red-400', 'bg-red-200'],
  orange: ['bg-orange-400', 'bg-orange-200'],
  amber: ['bg-amber-400', 'bg-amber-200'],
  green: ['bg-green-400', 'bg-green-200'],
  teal: ['bg-teal-400', 'bg-teal-200'],
  sky: ['bg-sky-400', 'bg-sky-200'],
  indigo: ['bg-indigo-400', 'bg-indigo-200'],
  violet: ['bg-violet-400', 'bg-violet-200'],
  slate: ['bg-slate-400', 'bg-slate-200'],
};

export const kindColors: Record<BlockKind, BlockColor> = {
  EVENT: 'sky',
  TASK: 'indigo',
  DEEP_WORK: 'violet',
};

/**
 * The background and text classes of a block: the colour chosen for it, else its goal's, else its
 * type's. A finished task is paler and struck through.
 */
export function fillOf({ color, goalColor, kind, completed }: Block) {
  const [solid, pale] = colorFills[color ?? goalColor ?? kindColors[kind]];
  return completed ? `${pale} text-neutral-700 line-through` : `${solid} text-neutral-950`;
}
