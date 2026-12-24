'use client';

import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { fieldClasses, selectClasses } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Block, CreateBlock, UpdateBlock } from '@/contracts/blocks';
import {
  blockKinds,
  formatMinute,
  parseTime,
  repeats,
  weekdaysFor,
  type BlockKind,
  type Repeat,
} from '@/domain/schedule/blocks';
import type { GoalColor } from '@/domain/goals/goal';
import { addDays, daysBetween, type LocalDate } from '@/domain/schedule/calendar';
import { defaultLength } from '@/domain/schedule/grid';
import { dayMinutes } from '@/domain/schedule/layout';
import { kindLabels, untitled } from './block-style';
import { ColorPicker } from './color-picker';
import { GoalFields } from './goal-fields';
import { WeekdayPicker } from './weekday-picker';

export type BlockValues = {
  title: string;
  date: LocalDate;
  /** The last day of an all-day block covering several. */
  endDate: LocalDate | null;
  /** `null` for an all-day block. */
  startMinute: number | null;
  durationMin: number | null;
  repeat: Repeat;
  /** The days of a weekly repeat, 1 = Monday. */
  weekdays: number[];
  kind: BlockKind;
  color: GoalColor | null;
  goalId: string | null;
  milestoneId: string | null;
  isImportant: boolean;
  notes: string;
};

export const emptyValues = (
  date: LocalDate,
  startMinute: number | null,
  durationMin: number | null,
  endDate: LocalDate | null = null,
): BlockValues => ({
  title: '',
  date,
  endDate,
  startMinute,
  durationMin,
  repeat: 'none',
  weekdays: [],
  kind: 'EVENT',
  color: null,
  goalId: null,
  milestoneId: null,
  isImportant: false,
  notes: '',
});

export const valuesOf = (block: Block): BlockValues => ({
  ...emptyValues(block.date, block.startMinute, block.durationMin, block.endDate),
  // Shown as an empty field, as it was left.
  title: block.title === untitled ? '' : block.title,
  kind: block.kind,
  color: block.color,
  goalId: block.goalId,
  milestoneId: block.milestoneId,
  isImportant: block.isImportant,
  notes: block.notes ?? '',
});

export const newBlock = ({ notes, weekdays, ...values }: BlockValues): CreateBlock => ({
  ...values,
  ...(values.repeat === 'weekly' && weekdays.length > 0 ? { weekdays } : {}),
  title: values.title.trim() || untitled,
  notes: notes.trim() || null,
});

/** Only what was edited, so changing a repeat leaves its other fields alone. */
export function changesTo(block: Block, values: BlockValues): UpdateBlock {
  const before = valuesOf(block);
  const changes: UpdateBlock = {};
  const title = values.title.trim() || untitled;
  if (title !== block.title) changes.title = title;
  if (values.notes.trim() !== before.notes) changes.notes = values.notes.trim() || null;
  if (values.date !== before.date) changes.date = values.date;
  // Sent with a new date too, so the server doesn't move the end a second time.
  if (values.endDate !== before.endDate || (changes.date && values.endDate)) {
    changes.endDate = values.endDate;
  }
  if (values.startMinute !== before.startMinute || values.durationMin !== before.durationMin) {
    changes.startMinute = values.startMinute;
    changes.durationMin = values.durationMin;
  }
  if (values.kind !== before.kind) changes.kind = values.kind;
  if (values.color !== before.color) changes.color = values.color;
  if (values.goalId !== before.goalId) changes.goalId = values.goalId;
  if (values.milestoneId !== before.milestoneId) changes.milestoneId = values.milestoneId;
  if (values.isImportant !== before.isImportant) changes.isImportant = values.isImportant;
  return changes;
}

const lengths = [15, 30, 45, 60, 90, 120, 180, 240];

function lengthLabel(minutes: number) {
  if (minutes < 60) return `${String(minutes)} minutes`;
  if (minutes % 30 === 0) return `${String(minutes / 60)} hour${minutes === 60 ? '' : 's'}`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}

type BlockFormProps = {
  initial: BlockValues;
  /** Whether a repeat can be chosen, which is only when adding. */
  repeatable: boolean;
  /** A day of an existing repeat. */
  repeating?: boolean;
  onSubmit: (values: BlockValues) => void;
};

export function BlockForm({ initial, repeatable, repeating = false, onSubmit }: BlockFormProps) {
  const id = useId();
  const [values, setValues] = useState(initial);
  const set = (changes: Partial<BlockValues>) => {
    setValues((current) => ({ ...current, ...changes }));
  };

  const allDay = values.startMinute === null;
  const [time, setTime] = useState(() => formatMinute(initial.startMinute ?? 9 * 60));
  const length = values.durationMin ?? initial.durationMin ?? defaultLength;
  const lengthChoices = [...new Set([...lengths, length])].sort((a, b) => a - b);

  const repeatLabels: Record<Repeat, string> = {
    none: 'Does not repeat',
    daily: 'Daily',
    weekdays: 'Every weekday (Monday to Friday)',
    weekends: 'Every weekend (Saturday and Sunday)',
    weekly: 'Weekly',
  };

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const startMinute = allDay ? null : parseTime(time);
    onSubmit({
      ...values,
      startMinute,
      durationMin: startMinute === null ? null : length,
      isImportant: values.repeat === 'none' && values.isImportant,
      endDate:
        severalDays && values.endDate && values.endDate > values.date ? values.endDate : null,
    });
  }

  const severalDays = allDay && !repeating && values.repeat === 'none';
  const endsTooLate = !allDay && (parseTime(time) ?? 0) + length > dayMinutes;

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          placeholder="Add title"
          required={values.kind === 'TASK'}
          // Adding an existing milestone keeps its title.
          readOnly={repeatable && values.kind === 'TASK' && values.milestoneId !== null}
          maxLength={120}
          value={values.title}
          onChange={(event) => {
            set({ title: event.target.value });
          }}
        />
      </div>
      <div className="flex flex-wrap gap-3 max-sm:*:flex-1 max-sm:*:basis-32">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-date`}>Date</Label>
          <Input
            id={`${id}-date`}
            type="date"
            required
            className="w-40 max-sm:w-full pointer-coarse:w-44"
            value={values.date}
            onChange={(event) => {
              const date = event.target.value;
              // The last day moves with the first, keeping the length.
              const endDate =
                date && values.date && values.endDate
                  ? addDays(date, daysBetween(values.date, values.endDate))
                  : values.endDate;
              set({ date, endDate });
            }}
          />
        </div>
        {severalDays && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-end`}>Ends on</Label>
            <Input
              id={`${id}-end`}
              type="date"
              min={values.date}
              className="w-40 max-sm:w-full pointer-coarse:w-44"
              value={values.endDate ?? values.date}
              onChange={(event) => {
                set({ endDate: event.target.value || null });
              }}
            />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-time`}>Time</Label>
          <Input
            id={`${id}-time`}
            type="time"
            required={!allDay}
            disabled={allDay}
            className="w-32 max-sm:w-full pointer-coarse:w-36"
            value={time}
            onChange={(event) => {
              setTime(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-length`}>Length</Label>
          <select
            id={`${id}-length`}
            disabled={allDay}
            className={selectClasses}
            value={length}
            onChange={(event) => {
              set({ durationMin: Number(event.target.value) });
            }}
          >
            {lengthChoices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {lengthLabel(minutes)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {endsTooLate && <p className="text-sm">A block must end by midnight.</p>}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4"
          checked={allDay}
          onChange={(event) => {
            set(
              event.target.checked
                ? { startMinute: null, durationMin: null }
                : { startMinute: parseTime(time) ?? 9 * 60, durationMin: length },
            );
          }}
        />
        All day
      </label>
      {repeatable && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-repeat`}>Repeat</Label>
          <select
            id={`${id}-repeat`}
            className={selectClasses}
            value={values.repeat}
            onChange={(event) => {
              set({
                repeat: repeats.find((value) => value === event.target.value) ?? 'none',
                weekdays: [],
              });
            }}
          >
            {repeats.map((value) => (
              <option key={value} value={value}>
                {repeatLabels[value]}
              </option>
            ))}
          </select>
          {values.repeat === 'weekly' && values.date && (
            <WeekdayPicker
              chosen={weekdaysFor('weekly', values.date, values.weekdays)}
              onChange={(weekdays) => {
                set({ weekdays });
              }}
            />
          )}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-kind`}>Type</Label>
        <select
          id={`${id}-kind`}
          className={selectClasses}
          value={values.kind}
          onChange={(event) => {
            set({ kind: blockKinds.find((kind) => kind === event.target.value) ?? 'EVENT' });
          }}
        >
          {blockKinds.map((kind) => (
            <option key={kind} value={kind}>
              {kindLabels[kind]}
            </option>
          ))}
        </select>
      </div>
      <GoalFields values={values} onChange={set} />
      <ColorPicker
        value={values.color}
        onChange={(color) => {
          set({ color });
        }}
      />
      {values.repeat === 'none' && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={values.isImportant}
            onChange={(event) => {
              set({ isImportant: event.target.checked });
            }}
          />
          {repeating ? 'Show this day in Horizon' : 'Show in Horizon'}
        </label>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-notes`}>Description (optional)</Label>
        <textarea
          id={`${id}-notes`}
          rows={3}
          maxLength={2000}
          className={`py-2 ${fieldClasses}`}
          value={values.notes}
          onChange={(event) => {
            set({ notes: event.target.value });
          }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="submit" disabled={endsTooLate}>
          Save
        </Button>
      </div>
    </form>
  );
}
