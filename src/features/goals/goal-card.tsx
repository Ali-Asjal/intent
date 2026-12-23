'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { Progress } from '@/components/ui/progress';
import type { Goal } from '@/contracts/goals';
import { goalStatuses } from '@/domain/goals/goal';
import { milestoneProgress } from '@/domain/goals/progress';
import { useGoalChange } from './api';
import { goalBorderClasses, goalColorClasses } from './colors';
import { DeleteButton, ErrorMessage } from './controls';
import { formatDate } from './format';
import { GoalForm } from './goal-form';
import { MilestoneList } from './milestone-list';
import { statusLabels } from './status';

export function GoalCard({ goal, move }: Readonly<{ goal: Goal; move: ReactNode }>) {
  const titleId = useId();
  const change = useGoalChange();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const progress = milestoneProgress(goal.milestones);

  function close() {
    setEditing(false);
    editButton.current?.focus();
  }

  return (
    <li>
      <Card
        role="article"
        aria-labelledby={titleId}
        className={cn('flex flex-col gap-3 border-2', goalBorderClasses[goal.color])}
      >
        {editing ? (
          <>
            <h2 id={titleId} className="sr-only">
              {goal.title}
            </h2>
            <GoalForm goal={goal} onSaved={close} onCancel={close} />
          </>
        ) : (
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <span
              aria-hidden
              className={cn('mt-1.5 size-3 shrink-0 rounded-full', goalColorClasses[goal.color])}
            />
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-semibold wrap-anywhere">
                {goal.title}
              </h2>
              {goal.why && (
                <p className="text-sm wrap-anywhere text-muted-foreground">{goal.why}</p>
              )}
              {goal.targetDate && (
                <p className="text-xs text-muted-foreground">
                  Target {formatDate(goal.targetDate)}
                </p>
              )}
            </div>
            <div className="ml-auto flex items-center">{move}</div>
          </div>
        )}

        {progress ? (
          <div className="flex flex-col gap-1">
            <p className="text-xs text-muted-foreground">
              {progress.completed} of {progress.total}{' '}
              {progress.total === 1 ? 'milestone' : 'milestones'}
            </p>
            <Progress
              aria-label={`Progress on ${goal.title}`}
              value={progress.completed}
              max={progress.total}
            />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No milestones yet.</p>
        )}

        <MilestoneList goal={goal} />

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <label className="flex items-center gap-2 text-sm">
            Status
            <select
              className="h-8 rounded-md border border-input bg-card px-2 text-sm"
              value={goal.status}
              onChange={(event) => {
                change.mutate({
                  method: 'PATCH',
                  path: `/goals/${goal.id}`,
                  body: { status: event.target.value },
                });
              }}
            >
              {goalStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${goal.title}`}
              ref={editButton}
              onClick={() => {
                setEditing(true);
              }}
            >
              Edit
            </Button>
            <DeleteButton
              name={goal.title}
              question="Delete this goal, its milestones and their calendar entries?"
              onDelete={() => {
                change.mutate({ method: 'DELETE', path: `/goals/${goal.id}` });
              }}
            />
          </div>
        </div>
        <ErrorMessage error={change.error} />
      </Card>
    </li>
  );
}
