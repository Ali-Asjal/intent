import type { Block } from '@/contracts/blocks';
import type { GoalColor } from '@/domain/goals/goal';
import type { BlockKind } from '@/domain/schedule/blocks';
import type { OutcomeState } from '@/domain/schedule/outcome';
import { goalColorClasses } from '../goals/colors';

/**
 * The start of a block's name for a screen reader: its title, how it went and when it is. That is
 * the order they are shown in, which speech control relies on.
 */
export const spokenStart = ({ title, result }: CalendarBlock, time: string) =>
  [title, result?.label, time].filter(Boolean).join(', ');

export const untitled = '(No title)';

/** How a plan went, for blocks that sessions are measured against. */
export type PlanResult = {
  state: OutcomeState;
  /** Such as `52m of 1h` or `Missed`. */
  label: string | null;
  /** When the work was done, to mark on the block. */
  work: readonly { startMinute: number; durationMin: number }[];
};

/** A block on the calendar. One with a `sessionId` shows work that was done without a plan. */
export type CalendarBlock = Block & { sessionId?: string; result?: PlanResult };

// Recorded work is tinted with a solid edge, so it can't be mistaken for a plan.
const recordedFills: Record<GoalColor, string> = {
  rose: 'border-goal-rose bg-goal-rose/20',
  red: 'border-goal-red bg-goal-red/20',
  orange: 'border-goal-orange bg-goal-orange/20',
  amber: 'border-goal-amber bg-goal-amber/20',
  green: 'border-goal-green bg-goal-green/20',
  teal: 'border-goal-teal bg-goal-teal/20',
  sky: 'border-goal-sky bg-goal-sky/20',
  indigo: 'border-goal-indigo bg-goal-indigo/20',
  violet: 'border-goal-violet bg-goal-violet/20',
  slate: 'border-goal-slate bg-goal-slate/20',
};

export const kindLabels: Record<BlockKind, string> = {
  EVENT: 'Event',
  TASK: 'Task',
  DEEP_WORK: 'Deep work',
};

// A plan that wasn't worked on fades to an outline, keeping its colour at the edge.
const missedFills: Record<GoalColor, string> = {
  rose: 'border-l-goal-rose',
  red: 'border-l-goal-red',
  orange: 'border-l-goal-orange',
  amber: 'border-l-goal-amber',
  green: 'border-l-goal-green',
  teal: 'border-l-goal-teal',
  sky: 'border-l-goal-sky',
  indigo: 'border-l-goal-indigo',
  violet: 'border-l-goal-violet',
  slate: 'border-l-goal-slate',
};

// Solid fills with near-black text, which stays readable in both themes. The pale ones are for
// finished tasks.
const paleFills: Record<GoalColor, string> = {
  rose: 'bg-[color-mix(in_oklab,var(--goal-rose)_42%,white)]',
  red: 'bg-[color-mix(in_oklab,var(--goal-red)_42%,white)]',
  orange: 'bg-[color-mix(in_oklab,var(--goal-orange)_42%,white)]',
  amber: 'bg-[color-mix(in_oklab,var(--goal-amber)_42%,white)]',
  green: 'bg-[color-mix(in_oklab,var(--goal-green)_42%,white)]',
  teal: 'bg-[color-mix(in_oklab,var(--goal-teal)_42%,white)]',
  sky: 'bg-[color-mix(in_oklab,var(--goal-sky)_42%,white)]',
  indigo: 'bg-[color-mix(in_oklab,var(--goal-indigo)_42%,white)]',
  violet: 'bg-[color-mix(in_oklab,var(--goal-violet)_42%,white)]',
  slate: 'bg-[color-mix(in_oklab,var(--goal-slate)_42%,white)]',
};

export const kindColors: Record<BlockKind, GoalColor> = {
  EVENT: 'sky',
  TASK: 'teal',
  DEEP_WORK: 'amber',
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
  result,
  ...block
}: Pick<CalendarBlock, 'color' | 'goalColor' | 'kind' | 'completed' | 'sessionId' | 'result'>) {
  const shown = shownColor(block);
  if (sessionId) return `border border-l-4 text-foreground ${recordedFills[shown]}`;
  if (result?.state === 'missed') {
    return `border border-dashed border-input border-l-4 [border-left-style:solid] bg-card text-muted-foreground ${missedFills[shown]}`;
  }
  return completed
    ? `${paleFills[shown]} text-neutral-700 line-through`
    : `${goalColorClasses[shown]} border-l-4 border-black/30 text-neutral-950`;
}
