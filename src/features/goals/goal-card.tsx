'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { Progress } from '@/components/ui/progress';
import type { Goal } from '@/contracts/goals';
import { goalStatuses } from '@/domain/goals/goal';
import { milestoneProgress } from '@/domain/goals/progress';
import { formatDuration } from '@/domain/sessions/time';
import { useGoalChange } from './api';
import { goalColorClasses } from './colors';
import { DeleteButton, ErrorMessage } from './controls';
import { StartButton } from '../sessions/start-button';
import { formatDate } from './format';
import { GoalForm } from './goal-form';
import { MilestoneList } from './milestone-list';
import { statusLabels } from './status';

export function GoalCard({
  goal,
  time,
  move,
}: Readonly<{
  goal: Goal;
  /** Focused time in milliseconds, or `null` until it is known. */
  time: { week: number; total: number } | null;
  move: ReactNode;
}>) {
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
        className="relative flex flex-col gap-3 overflow-hidden pl-6"
      >
        {/* A spine in the goal's colour, like a bound notebook. */}
        <span
          aria-hidden
          className={cn('absolute inset-y-0 left-0 w-1.5', goalColorClasses[goal.color])}
        />
        {editing ? (
          <>
            <h2 id={titleId} className="sr-only">
              {goal.title}
            </h2>
            <GoalForm goal={goal} onSaved={close} onCancel={close} />
          </>
        ) : (
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-xl font-semibold wrap-anywhere">
                {goal.title}
              </h2>
              {goal.why && (
                <p className="text-sm wrap-anywhere text-muted-foreground">{goal.why}</p>
              )}
              {(goal.tag ?? goal.targetDate) && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {goal.tag && (
                    <span className="rounded-full border px-2 py-0.5">
                      <span className="sr-only">Tag: </span>
                      {goal.tag}
                    </span>
                  )}
                  {goal.targetDate && <span>Target {formatDate(goal.targetDate)}</span>}
                </p>
              )}
              {/* Shown for its own sake: only milestones count as progress. */}
              {time && time.total > 0 && (
                <p className="text-xs text-muted-foreground">
                  Focused {formatDuration(time.week)} this week, {formatDuration(time.total)} in
                  total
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
              parts={progress.total}
              indicatorClassName={goalColorClasses[goal.color]}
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
              className="h-8 rounded-md border border-input bg-raised px-2 text-sm"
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
            {goal.status === 'ACTIVE' && (
              <StartButton
                variant="outline"
                size="sm"
                aria-label={`Start session for ${goal.title}`}
                sessionOn={{ goalId: goal.id }}
              >
                Start session
              </StartButton>
            )}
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
