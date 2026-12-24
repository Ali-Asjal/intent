'use client';

import { useDraggable } from '@dnd-kit/core';
import { useState } from 'react';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import type { Milestone } from '@/contracts/goals';
import type { LocalDate } from '@/domain/schedule/calendar';
import { useGoals } from '../goals/api';
import { goalColorClasses } from '../goals/colors';
import { AddToCalendar } from './add-to-calendar';
import type { DraggedMilestone } from './use-calendar-drag';

/** The blocks of a range of days, with changes that are still being saved. */
export type KnownBlocks = { from: LocalDate; to: LocalDate; blocks: readonly Block[] };

/** Shown until more are asked for. */
const shortList = 4;

/** Open milestones with nothing planned for them. Each can be dragged onto the calendar. */
export function Unscheduled({
  today,
  known,
}: Readonly<{ today: LocalDate | null; known: KnownBlocks | null }>) {
  const goals = useGoals();
  const [all, setAll] = useState(false);
  if (!today || !known) return null;

  // The calendar knows of changes before the goals do, for the days it has.
  const planned = new Set(
    known.blocks.flatMap((block) =>
      block.milestoneId && block.date >= today ? [block.milestoneId] : [],
    ),
  );
  const isPlanned = ({ id, next }: Milestone) =>
    planned.has(id) || (next !== null && (next.date < known.from || next.date > known.to));
  const open = (goals.data ?? [])
    .filter((goal) => goal.status === 'ACTIVE')
    .flatMap((goal) =>
      goal.milestones
        .filter((one) => one.completedAt === null && !isPlanned(one))
        .map(({ id, title }) => ({ id, title, goalId: goal.id, goalColor: goal.color })),
    );
  if (open.length === 0) return null;
  const shown = all ? open : open.slice(0, shortList);

  return (
    <SidebarSection title="Unscheduled" collapsible>
      <ul aria-label="Unscheduled milestones" className="flex flex-col">
        {shown.map((milestone) => (
          <Item key={milestone.id} milestone={milestone} />
        ))}
      </ul>
      {shown.length < open.length && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={() => {
            setAll(true);
          }}
        >
          Show {open.length - shown.length} more
        </Button>
      )}
    </SidebarSection>
  );
}

function Item({ milestone }: Readonly<{ milestone: DraggedMilestone }>) {
  // For the pointer only: the button does the same by keyboard.
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `milestone:${milestone.id}`,
    data: { type: 'milestone', milestone },
  });
  return (
    <li
      data-dragging={isDragging || undefined}
      className={cn('flex items-center rounded-md pl-1 hover:bg-muted', isDragging && 'opacity-40')}
    >
      <span
        ref={setNodeRef}
        {...listeners}
        title="Drag onto the calendar"
        className="flex min-w-0 flex-1 cursor-grab touch-manipulation items-center gap-2 py-1 text-sm select-none"
      >
        <span
          aria-hidden
          className={cn('size-2 shrink-0 rounded-full', goalColorClasses[milestone.goalColor])}
        />
        <span className="min-w-0 flex-1 truncate">{milestone.title}</span>
      </span>
      <AddToCalendar milestone={milestone} goalId={milestone.goalId} />
    </li>
  );
}
