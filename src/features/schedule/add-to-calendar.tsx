'use client';

import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { actionClasses } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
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
  inMenu = false,
  onClose,
}: Readonly<{
  milestone: Milestone;
  goalId: string;
  /** For a menu, where the words show too. */
  inMenu?: boolean;
  onClose?: () => void;
}>) {
  const [initial, setInitial] = useState<BlockValues | null>(null);
  const button = (
    <Button
      variant="ghost"
      size={inMenu ? 'sm' : 'icon'}
      className={inMenu ? actionClasses : 'size-8 text-muted-foreground hover:text-foreground'}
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
      {inMenu && 'Add to calendar'}
    </Button>
  );

  return (
    <>
      {inMenu ? button : <Tooltip label="Add to calendar">{button}</Tooltip>}
      <NewBlockDialog
        initial={initial}
        title="Add to calendar"
        onClose={() => {
          setInitial(null);
          onClose?.();
        }}
      />
    </>
  );
}
