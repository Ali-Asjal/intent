'use client';

import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { Progress } from '@/components/ui/progress';
import type { Goal } from '@/contracts/goals';
import { milestoneProgress } from '@/domain/goals/progress';
import { useGoals } from '../goals/api';
import { goalColorClasses } from '../goals/colors';
import { DueDate } from '../goals/due-date';
import { LoadProblem } from './load-problem';

/** More than this is a list to manage, which is what the Goals page is for. */
const most = 3;

/** The first few active goals, in the order they are kept in, with how far along each is. */
export function CurrentGoals() {
  const headingId = useId();
  const { data, isPending, error } = useGoals();
  const goals = data?.filter((goal) => goal.status === 'ACTIVE').slice(0, most) ?? [];

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex min-h-10 items-center justify-between gap-3 px-1">
        <h2 id={headingId} className="text-sm font-semibold text-muted-foreground">
          Current goals
        </h2>
        {goals.length > 0 && (
          <Button asChild variant="ghost" size="sm" className="-mr-2 text-muted-foreground">
            <Link href="/goals">
              All goals
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        )}
      </div>
      {error && <LoadProblem error={error} keys={['goals']} />}
      {isPending && (
        <p role="status" className="px-1 text-sm text-muted-foreground">
          Loading goals…
        </p>
      )}
      {data && goals.length === 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">No active goals yet.</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/goals">
              <Plus aria-hidden />
              Add a goal
            </Link>
          </Button>
        </Card>
      )}
      {goals.length > 0 && (
        <Card className="p-0">
          <ul aria-labelledby={headingId} className="flex flex-col divide-y">
            {goals.map((goal) => (
              <GoalLine key={goal.id} goal={goal} />
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

function GoalLine({ goal }: Readonly<{ goal: Goal }>) {
  const progress = milestoneProgress(goal.milestones);
  const next = goal.milestones.find((milestone) => milestone.completedAt === null);
  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <span
        aria-hidden
        className={cn('size-2.5 shrink-0 rounded-full', goalColorClasses[goal.color])}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-semibold wrap-anywhere">{goal.title}</p>
        {next && (
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
            <span className="wrap-anywhere">Next: {next.title}</span>
            {next.dueDate && <DueDate word="Due" date={next.dueDate} urgentOnly />}
          </p>
        )}
      </div>
      {progress && (
        <div className="flex w-20 shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums sm:w-36">
          <Progress
            aria-label={`Progress on ${goal.title}`}
            value={progress.completed}
            max={progress.total}
            parts={progress.total}
            className="min-w-0 flex-1"
            indicatorClassName={goalColorClasses[goal.color]}
          />
          <p>
            <span className="sr-only">Milestones done: </span>
            {progress.completed}/{progress.total}
          </p>
        </div>
      )}
    </li>
  );
}
