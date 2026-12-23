'use client';

import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toLocalDate } from '@/domain/schedule/calendar';
import { defaultLength } from '@/domain/schedule/grid';
import { NewBlockDialog } from './block-dialogs';
import { emptyValues, type BlockValues } from './block-form';
import { nextHour } from './format';

type Milestone = { id: string; title: string };

/** A button that plans a block for a milestone, starting at the next full hour. */
export function AddToCalendar({
  milestone,
  goalId,
}: Readonly<{ milestone: Milestone; goalId: string }>) {
  const [initial, setInitial] = useState<BlockValues | null>(null);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        title="Add to calendar"
        aria-label={`Add to calendar: ${milestone.title}`}
        onClick={() => {
          const now = new Date();
          setInitial({
            ...emptyValues(toLocalDate(now), nextHour(now), defaultLength),
            title: milestone.title,
            kind: 'TASK',
            goalId,
            milestoneId: milestone.id,
          });
        }}
      >
        <CalendarPlus aria-hidden />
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
