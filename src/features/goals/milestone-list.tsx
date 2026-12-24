'use client';

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil, Plus } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, type SyntheticEvent } from 'react';
import { ActionMenu, actionClasses } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/tooltip';
import type { Goal, Milestone } from '@/contracts/goals';
import { moveId, sortByIds } from '@/domain/goals/order';
import { AddToCalendar } from '../schedule/add-to-calendar';
import { dayFormat } from '../schedule/format';
import { StartButton } from '../sessions/start-button';
import { useTimeFormat } from '../settings/use-clock';
import { useGoalChange, type GoalChange } from './api';
import { DeleteButton, ErrorMessage } from './controls';
import { DueDate } from './due-date';

export function MilestoneList({
  goal,
  compact,
}: Readonly<{
  goal: Goal;
  /** The card is narrow, so each milestone keeps what can be done with it in a menu. */
  compact: boolean;
}>) {
  const change = useGoalChange();
  const dndId = useId();
  // The order just chosen, shown until the server's copy catches up.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const milestones = chosen ? sortByIds(goal.milestones, chosen) : goal.milestones;
  const ids = milestones.map((milestone) => milestone.id);

  const sensors = useSensors(
    // A few pixels of movement, so that a click on the handle is still a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Applies an edit to this goal's milestones ahead of the server's reply.
  const edit = (update: (milestones: Milestone[]) => Milestone[]) => (goals: Goal[]) =>
    goals.map((other) =>
      other.id === goal.id ? { ...other, milestones: update(other.milestones) } : other,
    );

  function reorder(order: string[]) {
    if (order.every((id, index) => id === ids[index])) return;
    setChosen(order);
    change.mutate(
      { method: 'PUT', path: `/goals/${goal.id}/milestones/order`, body: { ids: order } },
      {
        onSettled: () => {
          setChosen(null);
        },
      },
    );
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over) return;
    reorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  // Screen readers would otherwise hear the database IDs.
  const nameOf = (id: UniqueIdentifier) =>
    milestones.find((milestone) => milestone.id === id)?.title ?? 'milestone';
  const placeOf = (id: UniqueIdentifier) =>
    `position ${String(ids.indexOf(String(id)) + 1)} of ${String(ids.length)}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, ${placeOf(active.id)}.`,
    // Silent while the item is over itself, or it would talk over "Picked up".
    onDragOver: ({ active, over }) =>
      over && over.id !== active.id ? `${nameOf(active.id)} is at ${placeOf(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${nameOf(active.id)} at ${placeOf(over.id)}.`
        : `Dropped ${nameOf(active.id)}.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} was not moved.`,
  };

  return (
    <div className="flex flex-col gap-1">
      {milestones.length > 0 && (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{ announcements }}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul
              aria-label={`Milestones for ${goal.title}`}
              className="flex flex-col divide-y divide-border/70"
            >
              {milestones.map((milestone) => (
                <MilestoneRow
                  key={milestone.id}
                  milestone={milestone}
                  goalId={goal.id}
                  active={goal.status === 'ACTIVE'}
                  compact={compact}
                  onChange={(body) => {
                    change.mutate({
                      method: 'PATCH',
                      path: `/milestones/${milestone.id}`,
                      body,
                      optimistic:
                        body.completed === undefined
                          ? undefined
                          : edit((milestones) =>
                              milestones.map((other) =>
                                other.id === milestone.id
                                  ? {
                                      ...other,
                                      completedAt: body.completed ? new Date().toISOString() : null,
                                    }
                                  : other,
                              ),
                            ),
                    });
                  }}
                  onDelete={() => {
                    change.mutate({ method: 'DELETE', path: `/milestones/${milestone.id}` });
                  }}
                  onMove={(step) => {
                    reorder(moveId(ids, milestone.id, step));
                  }}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <ErrorMessage error={change.error} />
      <AddMilestone goal={goal} />
    </div>
  );
}

type MilestoneRowProps = {
  milestone: Milestone;
  goalId: string;
  /** Whether its goal is being worked on. */
  active: boolean;
  compact: boolean;
  /** Moves the milestone one place, for people who can't drag. */
  onMove: (step: -1 | 1) => void;
  onChange: (body: { title?: string; dueDate?: string | null; completed?: boolean }) => void;
  onDelete: () => void;
};

function MilestoneRow({
  milestone,
  goalId,
  active,
  compact,
  onMove,
  onChange,
  onDelete,
}: MilestoneRowProps) {
  const { formatTime } = useTimeFormat();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: milestone.id });
  const [menuOpen, setMenuOpen] = useState(false);
  const rowStyle = {
    // Up and down only.
    transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
    transition,
  };
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(false);
  const [title, setTitle] = useState(milestone.title);
  const [dueDate, setDueDate] = useState(milestone.dueDate ?? '');
  const done = milestone.completedAt !== null;

  function close() {
    setEdited(true);
    setEditing(false);
  }

  if (editing) {
    return (
      <li ref={setNodeRef} style={rowStyle}>
        <form
          aria-label={`Edit ${milestone.title}`}
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onChange({ title, dueDate: dueDate || null });
            close();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        >
          <Input
            autoFocus
            required
            maxLength={120}
            aria-label="Milestone title"
            className="min-w-40 flex-1"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
          <Input
            type="date"
            aria-label="Due date"
            className="w-40"
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value);
            }}
          />
          <Button type="submit" size="sm">
            Save
          </Button>
          <Button variant="ghost" size="sm" onClick={close}>
            Cancel
          </Button>
        </form>
      </li>
    );
  }

  function edit() {
    setTitle(milestone.title);
    setDueDate(milestone.dueDate ?? '');
    setEditing(true);
  }

  const start = (inMenu: boolean, close?: () => void) =>
    !done &&
    active && (
      <StartButton
        variant="ghost"
        size={inMenu ? 'sm' : 'icon'}
        className={inMenu ? actionClasses : 'size-8 text-muted-foreground hover:text-foreground'}
        tooltip={inMenu ? undefined : 'Start session'}
        aria-label={`Start session: ${milestone.title}`}
        sessionOn={{ milestoneId: milestone.id }}
        onStarted={close}
      >
        {inMenu && 'Start session'}
      </StartButton>
    );
  const remove = (inMenu: boolean) => (
    <DeleteButton
      iconOnly={!inMenu}
      inMenu={inMenu}
      name={milestone.title}
      question="Delete this milestone and its calendar entries?"
      onDelete={onDelete}
    />
  );

  return (
    <li
      ref={setNodeRef}
      style={rowStyle}
      className={cn(
        'flex items-start gap-x-1 py-1 transition-colors first:border-t-0 hover:bg-muted/40',
        // Where they are asked about, the question goes under the milestone.
        !compact && 'flex-wrap items-center justify-between',
        isDragging && 'relative z-10 rounded-md bg-muted shadow-float',
      )}
    >
      {/* Drag to move. A click without dragging offers the same moves as buttons. */}
      <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Popover.Anchor asChild>
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon"
            className={cn(
              'cursor-grab touch-none text-muted-foreground/70 hover:text-foreground active:cursor-grabbing',
              compact ? 'h-9 w-6 pointer-coarse:h-11 pointer-coarse:w-7' : 'size-8',
            )}
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${milestone.title}`}
            onClick={() => {
              setMenuOpen((open) => !open);
            }}
          >
            <GripVertical aria-hidden />
          </Button>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            align="start"
            aria-label={`Move ${milestone.title}`}
            className="z-50 flex animate-pop-in flex-col rounded-lg border bg-raised p-1 shadow-float data-[state=closed]:animate-pop-out"
          >
            {([-1, 1] as const).map((step) => (
              <Button
                key={step}
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => {
                  setMenuOpen(false);
                  onMove(step);
                }}
              >
                {step === -1 ? 'Move up' : 'Move down'}
              </Button>
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <label
        className={cn(
          'flex min-w-0 flex-1 cursor-pointer gap-x-2.5 text-sm',
          compact ? 'min-h-9 items-start py-2 pointer-coarse:py-3' : 'basis-48 items-center py-1',
        )}
      >
        <input
          type="checkbox"
          className={cn('size-4', compact && 'mt-0.5')}
          checked={done}
          onChange={(event) => {
            onChange({ completed: event.target.checked });
          }}
        />
        <span
          className={cn(
            'flex min-w-0 flex-1',
            compact ? 'flex-col gap-0.5' : 'flex-wrap items-center gap-x-3',
          )}
        >
          <span
            className={cn(
              'min-w-0 wrap-anywhere transition-colors',
              !compact && 'flex-1 basis-32',
              done && 'text-muted-foreground line-through',
            )}
          >
            {milestone.title}
          </span>
          {(milestone.dueDate ?? (milestone.next && !done)) && (
            <span className="flex flex-wrap gap-x-3">
              {milestone.dueDate && <DueDate word="Due" date={milestone.dueDate} done={done} />}
              {milestone.next && !done && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  Planned {dayFormat.format(milestone.next.date)}
                  {milestone.next.startMinute !== null &&
                    `, ${formatTime(milestone.next.startMinute)}`}
                </span>
              )}
            </span>
          )}
        </span>
      </label>
      {compact ? (
        <ActionMenu name={milestone.title} autoFocus={edited}>
          {(close) => (
            <>
              {start(true, close)}
              {!done && (
                <AddToCalendar milestone={milestone} goalId={goalId} inMenu onClose={close} />
              )}
              <Button variant="edit" size="sm" className={actionClasses} onClick={edit}>
                <Pencil aria-hidden />
                Edit milestone
              </Button>
              {remove(true)}
            </>
          )}
        </ActionMenu>
      ) : (
        <div className="ml-auto flex items-center">
          {start(false)}
          {!done && <AddToCalendar milestone={milestone} goalId={goalId} />}
          <Tooltip label="Edit">
            <Button
              variant="edit"
              size="icon"
              className="size-8"
              aria-label={`Edit ${milestone.title}`}
              autoFocus={edited}
              onClick={edit}
            >
              <Pencil aria-hidden />
            </Button>
          </Tooltip>
          {remove(false)}
        </div>
      )}
    </li>
  );
}

function AddMilestone({ goal }: Readonly<{ goal: Goal }>) {
  const change = useGoalChange();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  // Only a button until asked for, to keep the card small. Stays open for adding several.
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  function collapse() {
    setExpanded(false);
    setCollapsed(true);
    setTitle('');
    setDueDate('');
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const request: GoalChange = {
      method: 'POST',
      path: `/goals/${goal.id}/milestones`,
      body: { title, dueDate: dueDate || null },
    };
    change.mutate(request, {
      onSuccess: () => {
        setTitle('');
        setDueDate('');
      },
    });
  }

  if (!expanded) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        autoFocus={collapsed}
        onClick={() => {
          setExpanded(true);
        }}
      >
        <Plus aria-hidden />
        Add milestone
      </Button>
    );
  }

  return (
    <form
      aria-label={`Add a milestone to ${goal.title}`}
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') collapse();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <Input
        required
        autoFocus
        maxLength={120}
        aria-label="New milestone"
        placeholder="Add a milestone"
        className="min-w-40 flex-1"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
        }}
      />
      <Input
        type="date"
        aria-label="Due date (optional)"
        className="w-40"
        value={dueDate}
        onChange={(event) => {
          setDueDate(event.target.value);
        }}
      />
      <Button type="submit" variant="outline" size="sm" disabled={change.isPending}>
        Add
      </Button>
      <Button variant="ghost" size="sm" onClick={collapse}>
        Cancel
      </Button>
      <ErrorMessage error={change.error} />
    </form>
  );
}
