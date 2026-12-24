'use client';

import Link from 'next/link';
import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { useGoals } from '../goals/api';
import type { BlockValues } from './block-form';

const fieldClasses = 'h-9 rounded-md border border-input bg-card px-3 text-sm';

type GoalFieldsProps = {
  values: BlockValues;
  onChange: (changes: Partial<BlockValues>) => void;
};

/**
 * The goal and milestone of a block. A task is a milestone, so it needs a goal, and leaving the
 * milestone as "New" adds one to that goal.
 */
export function GoalFields({ values, onChange }: Readonly<GoalFieldsProps>) {
  const id = useId();
  const goals = useGoals();
  const task = values.kind === 'TASK';
  const open = (goals.data ?? []).filter(
    (goal) => goal.status === 'ACTIVE' || goal.id === values.goalId,
  );
  const milestones = open
    .filter((goal) => values.goalId === null || goal.id === values.goalId)
    .flatMap((goal) =>
      goal.milestones
        .filter((one) => one.completedAt === null || one.id === values.milestoneId)
        .map((one) => ({ ...one, goalId: goal.id })),
    );

  if (task && goals.data && open.length === 0) {
    return (
      <p className="text-sm">
        Tasks are milestones on a goal.{' '}
        <Link href="/goals" className="underline">
          Create a goal first
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={`${id}-goal`}>Goal</Label>
        <select
          id={`${id}-goal`}
          required={task}
          className={fieldClasses}
          value={values.goalId ?? ''}
          onChange={(event) => {
            onChange({ goalId: event.target.value || null, milestoneId: null });
          }}
        >
          <option value="">{task ? 'Choose a goal' : 'None'}</option>
          {open.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.title}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={`${id}-milestone`}>Milestone</Label>
        <select
          id={`${id}-milestone`}
          className={fieldClasses}
          value={values.milestoneId ?? ''}
          onChange={(event) => {
            const found = milestones.find((one) => one.id === event.target.value);
            onChange({
              milestoneId: found?.id ?? null,
              goalId: found?.goalId ?? values.goalId,
              // A task goes by its milestone's title, and so does anything not named yet.
              ...(found && (task || !values.title.trim()) ? { title: found.title } : {}),
            });
          }}
        >
          <option value="">{task ? 'New milestone' : 'None'}</option>
          {milestones.map((one) => (
            <option key={one.id} value={one.id}>
              {one.title}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
