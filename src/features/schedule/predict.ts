import type { Block, UpdateBlock } from '@/contracts/blocks';
import type { GoalColor } from '@/domain/goals/goal';
import { byStartTime, datesInRange, weekdayOf, weekdaysFor } from '@/domain/schedule/blocks';
import { addDays, daysBetween, type LocalDate } from '@/domain/schedule/calendar';
import { lastDayOf } from '@/domain/schedule/spans';
import type { BlockValues } from './block-form';
import { untitled } from './block-style';
import type { Change } from './outbox';
import { keyOf, type Scope } from './requests';

// What the calendar will look like once the server has made a change, so that it can be shown at
// once. Each prediction gives the same result when applied twice, because the server's answer may
// already include it. Anything guessed wrong is put right by the next answer.

export type Range = { from: LocalDate; to: LocalDate };
/** Turns the blocks known for a range of days into those after a change. */
export type Prediction = (blocks: Block[], range: Range) => Block[];

const inRange = (block: Block, { from, to }: Range) => block.date <= to && lastDayOf(block) >= from;

const arrange = (blocks: Block[], range: Range) =>
  blocks.filter((block) => inRange(block, range)).sort(byStartTime);

type NewIds = { id: string; milestoneId: string | null };

export function predictNew(
  values: BlockValues,
  { id, milestoneId }: NewIds,
  goalColor: GoalColor | null,
): Prediction {
  const { date, endDate, repeat, weekdays: chosen, notes, ...fields } = values;
  const block: Block = {
    ...fields,
    id,
    title: values.title.trim() || untitled,
    notes: notes.trim() || null,
    date,
    endDate: endDate !== null && endDate > date ? endDate : null,
    seriesId: null,
    occurrenceDate: null,
    weekdays: [],
    completed: false,
    completedAt: null,
    milestoneId,
    goalColor,
  };
  if (repeat === 'none') {
    return (blocks, range) => arrange([...blocks.filter((one) => one.id !== id), block], range);
  }

  const weekdays = weekdaysFor(repeat, date, chosen);
  return (blocks, range) => {
    const days = datesInRange({ weekdays, startsOn: date, endsOn: null }, range.from, range.to);
    return arrange(
      [
        ...blocks.filter((one) => one.seriesId !== id),
        ...days.map((day) => ({
          ...block,
          date: day,
          seriesId: id,
          occurrenceDate: day,
          weekdays,
        })),
      ],
      range,
    );
  };
}

type GoalColorOf = (goalId: string | null) => GoalColor | null;

/** One block with `changes` made to it. */
export function changed(block: Block, changes: UpdateBlock, goalColorOf: GoalColorOf): Block {
  const next = { ...block, ...changes };
  if (changes.goalId !== undefined && changes.goalId !== block.goalId) {
    next.goalColor = goalColorOf(changes.goalId);
    // A task takes its milestone along to another goal. Anything else leaves it behind.
    if (changes.milestoneId === undefined && next.kind !== 'TASK') next.milestoneId = null;
  }
  if (next.kind !== 'TASK') {
    next.completed = false;
    next.completedAt = null;
  }
  // Only a single all-day block covers several days, and it keeps its length when moved.
  if (next.startMinute !== null || next.seriesId !== null) next.endDate = null;
  else if (changes.endDate === undefined && block.endDate !== null) {
    next.endDate = addDays(next.date, daysBetween(block.date, block.endDate));
  }
  if (next.endDate !== null && next.endDate <= next.date) next.endDate = null;
  return next;
}

export function predictEdit(
  block: Block,
  changes: UpdateBlock,
  scope: Scope,
  { nextId, goalColorOf }: { nextId: string; goalColorOf: GoalColorOf },
): Prediction {
  const key = keyOf(block);
  const { seriesId, occurrenceDate: from } = block;

  if (scope === 'day' || seriesId === null || from === null) {
    return (blocks, range) => {
      // Built on what is there, which may hold an earlier change.
      const current = blocks.find((one) => keyOf(one) === key) ?? block;
      return arrange(
        [...blocks.filter((one) => keyOf(one) !== key), changed(current, changes, goalColorOf)],
        range,
      );
    };
  }

  const { date: newDate = from, ...content } = changes;
  const shift = daysBetween(from, newDate);
  const weekdays = shift === 0 ? block.weekdays : [weekdayOf(newDate)];

  return (blocks, range) =>
    arrange(
      blocks.map((one) => {
        if (one.seriesId !== seriesId || one.occurrenceDate === null) return one;
        if (scope === 'future' && one.occurrenceDate < from) return one;
        // Already on its new weekday, so the server's answer has the change.
        if (shift !== 0 && weekdayOf(one.occurrenceDate) !== weekdayOf(from)) return one;
        const target = one.occurrenceDate === from;
        const occurrenceDate = addDays(one.occurrenceDate, shift);
        // A day changed on its own keeps that under the new series.
        const own = one.id !== seriesId;
        const moved: Block = {
          ...one,
          weekdays,
          occurrenceDate,
          ...(scope === 'future' ? { seriesId: nextId, id: own ? one.id : nextId } : {}),
        };
        if (scope === 'future' && own && !target) return moved;
        // A day moved on its own stays where it is.
        const date =
          target && changes.date !== undefined
            ? newDate
            : one.date === one.occurrenceDate
              ? occurrenceDate
              : one.date;
        return changed(moved, { ...content, date }, goalColorOf);
      }),
      range,
    );
}

/** A task is done when its milestone is, wherever that is planned. */
export const predictToggle =
  ({ milestoneId, completed }: Block, at: string): Prediction =>
  (blocks) =>
    blocks.map((one) =>
      one.kind === 'TASK' && one.milestoneId === milestoneId
        ? { ...one, completed: !completed, completedAt: completed ? null : at }
        : one,
    );

/** The prediction for a change. One that isn't known leaves the blocks as they are. */
export function predictionFor(change: Change | undefined): Prediction {
  switch (change?.type) {
    case 'new':
      return predictNew(change.values, change, change.goalColor);
    case 'edit':
      return predictEdit(change.block, change.changes, change.scope, {
        nextId: change.nextId,
        goalColorOf: () => change.goalColor,
      });
    case 'toggle':
      return predictToggle(change.block, change.at);
    case 'removal':
      return predictRemoval(change.block, change.scope);
    case 'drop':
      return (blocks) => blocks.filter((one) => one.id !== change.id);
    case undefined:
      return (blocks) => blocks;
  }
}

export function predictRemoval(block: Block, scope: Scope): Prediction {
  const { seriesId, occurrenceDate: from } = block;
  const key = keyOf(block);
  return (blocks) =>
    blocks.filter((one) => {
      if (scope === 'day' || seriesId === null) return keyOf(one) !== key;
      if (one.seriesId !== seriesId) return true;
      return scope === 'future' && (one.occurrenceDate ?? '') < (from ?? '');
    });
}
