'use client';

import { useDraggable } from '@dnd-kit/core';
import { Flag, GripVertical } from 'lucide-react';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { cn } from '@/components/ui/cn';
import type { HorizonItem } from '@/contracts/horizon';
import { formatMinute } from '@/domain/schedule/blocks';
import type { LocalDate } from '@/domain/schedule/calendar';
import { useGoals } from '../goals/api';
import { goalColorClasses } from '../goals/colors';
import { AddToCalendar } from './add-to-calendar';
import { useHorizon } from './api';
import { dayFormat } from './format';

const groups = [
  ['tomorrow', 'Tomorrow'],
  ['thisWeek', 'This week'],
  ['later', 'Later'],
] as const;

const typeLabels: Record<HorizonItem['type'], string> = {
  block: 'Important',
  milestone: 'Milestone due',
  goal: 'Goal target',
};

export function CalendarSidebar({
  today,
  onSelectDate,
}: Readonly<{ today: LocalDate | null; onSelectDate: (date: LocalDate) => void }>) {
  const horizon = useHorizon(today);
  const goals = useGoals();
  const unscheduled = goals.data
    ?.filter((goal) => goal.status === 'ACTIVE')
    .flatMap((goal) =>
      goal.milestones
        .filter((milestone) => milestone.completedAt === null && !milestone.scheduled)
        .map((milestone) => ({
          id: milestone.id,
          title: milestone.title,
          goalId: goal.id,
          goalTitle: goal.title,
        })),
    );

  return (
    <>
      <SidebarSection title="Horizon">
        {horizon.error && (
          <p role="alert" className="text-sm">
            {horizon.error.message}
          </p>
        )}
        {groups.map(([group, label]) => {
          const items = horizon.data?.[group];
          return (
            <div key={group} className="flex flex-col gap-1">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {label}
              </h3>
              {items?.length === 0 && (
                <p className="text-sm text-muted-foreground">Nothing coming up.</p>
              )}
              <ul aria-label={label} className="flex flex-col gap-1">
                {items?.map((item) => (
                  <li key={`${item.type}:${item.id}`}>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer gap-2 rounded-md p-1 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        onSelectDate(item.date);
                      }}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'w-1 shrink-0 rounded-full',
                          item.color ? goalColorClasses[item.color] : 'bg-primary',
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block wrap-anywhere">
                          {item.type === 'goal' && (
                            <Flag aria-hidden className="mr-1 inline size-3" />
                          )}
                          {item.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {typeLabels[item.type]} · {dayFormat.format(item.date)}
                          {item.startMinute !== null && `, ${formatMinute(item.startMinute)}`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </SidebarSection>
      <SidebarSection title="Unscheduled milestones">
        {unscheduled?.length === 0 && (
          <p className="text-sm text-muted-foreground">No unscheduled milestones.</p>
        )}
        <ul aria-label="Unscheduled" className="flex flex-col gap-1">
          {unscheduled?.map((milestone) => (
            <UnscheduledMilestone key={milestone.id} milestone={milestone} />
          ))}
        </ul>
      </SidebarSection>
    </>
  );
}

type Unscheduled = { id: string; title: string; goalId: string; goalTitle: string };

function UnscheduledMilestone({ milestone }: { milestone: Unscheduled }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `milestone:${milestone.id}`,
    data: { type: 'milestone', milestone },
  });

  return (
    <li className={cn('flex items-center gap-1', isDragging && 'opacity-40')}>
      {/* Dragging is for the pointer. The button beside it does the same by click or keyboard. */}
      <div
        ref={setNodeRef}
        {...listeners}
        className="flex min-w-0 flex-1 cursor-grab touch-none items-center gap-1 rounded-md p-1 text-sm hover:bg-muted"
      >
        <GripVertical aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 wrap-anywhere">
          {milestone.title}
          <span className="block text-xs text-muted-foreground">{milestone.goalTitle}</span>
        </span>
      </div>
      <AddToCalendar milestone={milestone} goalId={milestone.goalId} compact />
    </li>
  );
}
