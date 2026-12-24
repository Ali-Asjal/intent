'use client';

import { cn } from '@/components/ui/cn';
import { dueState } from '@/domain/goals/due';
import { toLocalDate } from '@/domain/schedule/calendar';
import { useNow } from '../schedule/use-now';
import { formatDate } from './format';

type DueDateProps = {
  /** What is due, such as `Due` or `Target`. */
  word: string;
  date: string;
  /** Nothing is late once it is done. */
  done?: boolean;
  /** Left out while there is no hurry, where there is little room. */
  urgentOnly?: boolean;
};

/** A date to finish by, which stands out as it comes near or goes by. */
export function DueDate({ word, date, done = false, urgentOnly = false }: Readonly<DueDateProps>) {
  const now = useNow();
  const state = now && !done ? dueState(date, toLocalDate(now)) : 'later';
  if (urgentOnly && state === 'later') return null;
  return (
    <span
      className={cn(
        'shrink-0 text-xs text-muted-foreground',
        state === 'overdue' && 'font-medium text-alert',
        (state === 'today' || state === 'tomorrow') && 'font-medium text-highlight',
      )}
    >
      {state === 'overdue'
        ? `Overdue, ${formatDate(date)}`
        : state === 'later'
          ? `${word} ${formatDate(date)}`
          : `${word} ${state}`}
    </span>
  );
}
