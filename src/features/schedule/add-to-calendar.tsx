'use client';

import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toLocalDate } from '@/domain/schedule/calendar';
import { defaultLength } from '@/domain/schedule/grid';
import { NewBlockDialog } from './block-dialogs';
import { emptyValues, type BlockValues } from './block-form';

type Milestone = { id: string; title: string };

/** A button that plans a block for a milestone, starting at the next full hour. */
export function AddToCalendar({
  milestone,
  goalId,
  compact = false,
}: Readonly<{ milestone: Milestone; goalId: string; compact?: boolean }>) {
  const [initial, setInitial] = useState<BlockValues | null>(null);

  return (
    <>
      <Button
        variant="ghost"
        size={compact ? 'icon' : 'sm'}
        className={compact ? 'size-8' : undefined}
        aria-label={`Add to calendar: ${milestone.title}`}
        onClick={() => {
          const now = new Date();
          const start = Math.min(now.getHours() + 1, 23) * 60;
          setInitial({
            ...emptyValues(toLocalDate(now), start, defaultLength),
            title: milestone.title,
            kind: 'TASK',
            goalId,
            milestoneId: milestone.id,
          });
        }}
      >
        <CalendarPlus aria-hidden />
        {!compact && 'Add to calendar'}
      </Button>
      <NewBlockDialog
        initial={initial}
        title="Add to calendar"
        onClose={() => {
          setInitial(null);
        }}
      />
    </>
  );
}
