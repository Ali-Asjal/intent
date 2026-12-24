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
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import type { Goal, Milestone } from '@/contracts/goals';
import { moveId, sortByIds } from '@/domain/goals/order';
import { AddToCalendar } from '../schedule/add-to-calendar';
import { dayFormat } from '../schedule/format';
import { StartButton } from '../sessions/start-button';
import { useTimeFormat } from '../settings/use-clock';
import { useGoalChange, type GoalChange } from './api';
import { DeleteButton, ErrorMessage } from './controls';
import { formatDate } from './format';

export function MilestoneList({ goal }: Readonly<{ goal: Goal }>) {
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
    <div className="flex flex-col gap-2">
      {milestones.length > 0 && (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{ announcements }}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul aria-label={`Milestones for ${goal.title}`} className="flex flex-col gap-1">
              {milestones.map((milestone) => (
                <MilestoneRow
                  key={milestone.id}
                  milestone={milestone}
                  goalId={goal.id}
                  active={goal.status === 'ACTIVE'}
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
  /** Moves the milestone one place, for people who can't drag. */
  onMove: (step: -1 | 1) => void;
  onChange: (body: { title?: string; dueDate?: string | null; completed?: boolean }) => void;
  onDelete: () => void;
};

function MilestoneRow({
  milestone,
  goalId,
  active,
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

  return (
    <li
      ref={setNodeRef}
      style={rowStyle}
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-2 rounded-md',
        isDragging && 'relative z-10 bg-muted shadow-md',
      )}
    >
      {/* Drag to move. A click without dragging offers the same moves as buttons. */}
      <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Popover.Anchor asChild>
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon"
            className="size-8 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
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
            className="animate-pop-in z-50 flex flex-col rounded-lg border bg-raised p-1 shadow-xl"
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
      <label className="flex min-w-0 flex-1 basis-48 cursor-pointer flex-wrap items-center gap-x-2 py-1 text-sm">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-primary"
          checked={done}
          onChange={(event) => {
            onChange({ completed: event.target.checked });
          }}
        />
        <span
          className={cn(
            'min-w-0 flex-1 basis-32 wrap-anywhere',
            done && 'text-muted-foreground line-through',
          )}
        >
          {milestone.title}
        </span>
        {milestone.dueDate && (
          <span className="shrink-0 text-xs text-muted-foreground">
            Due {formatDate(milestone.dueDate)}
          </span>
        )}
        {milestone.next && !done && (
          <span className="shrink-0 text-xs text-muted-foreground">
            Planned {dayFormat.format(milestone.next.date)}
            {milestone.next.startMinute !== null && `, ${formatTime(milestone.next.startMinute)}`}
          </span>
        )}
      </label>
      <div className="ml-auto flex items-center">
        {!done && active && (
          <StartButton
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Start session: ${milestone.title}`}
            sessionOn={{ milestoneId: milestone.id }}
          />
        )}
        {!done && <AddToCalendar milestone={milestone} goalId={goalId} />}
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          title="Edit"
          aria-label={`Edit ${milestone.title}`}
          autoFocus={edited}
          onClick={() => {
            setTitle(milestone.title);
            setDueDate(milestone.dueDate ?? '');
            setEditing(true);
          }}
        >
          <Pencil aria-hidden />
        </Button>
        <DeleteButton
          iconOnly
          name={milestone.title}
          question="Delete this milestone and its calendar entries?"
          onDelete={onDelete}
        />
      </div>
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
