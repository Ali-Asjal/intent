'use client';

import { Pencil, Trash2, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import { useGoals } from '../goals/api';
import { goalColorClasses } from '../goals/colors';
import { StartButton } from '../sessions/start-button';
import { kindLabels, shownColor } from './block-style';
import { useCalendarChanges } from './changes';
import { anchorRect, cardClasses, cardSide } from './card';
import { daySpan, timeRange } from './format';

type BlockDetailsProps = {
  block: Block;
  /** The block on the calendar, which the card sits beside. */
  anchor: HTMLElement;
  onEdit: () => void;
  onClose: () => void;
};

const removals = [
  ['day', 'Delete this event'],
  ['future', 'Delete this and following events'],
  ['all', 'Delete all events'],
] as const;

/** The small card beside a block: what it is, and the few things done with it most. */
export function BlockDetails({ block, anchor, onEdit, onClose }: Readonly<BlockDetailsProps>) {
  const { toggle, remove } = useCalendarChanges();
  const goals = useGoals();
  const goal = goals.data?.find((one) => one.id === block.goalId);
  const milestone = goal?.milestones.find((one) => one.id === block.milestoneId);
  const [deleting, setDeleting] = useState(false);
  const clickedAway = useRef(false);
  const virtual = useMemo(
    () => ({
      current: { getBoundingClientRect: () => anchorRect(anchor.getBoundingClientRect()) },
    }),
    [anchor],
  );
  const [side] = useState(() => cardSide(anchor.getBoundingClientRect()));

  return (
    <Popover.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Popover.Anchor virtualRef={virtual} />
      <Popover.Portal>
        <Popover.Content
          side={side}
          align="start"
          sideOffset={8}
          collisionPadding={16}
          sticky="always"
          aria-label={block.title}
          onInteractOutside={(event) => {
            // The block itself decides what pressing it does.
            if (event.target instanceof Node && anchor.contains(event.target))
              event.preventDefault();
            else clickedAway.current = true;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!clickedAway.current) anchor.focus();
          }}
          className={cn(cardClasses, 'flex flex-col gap-3')}
        >
          <div className="flex items-start gap-2">
            <span
              aria-hidden
              className={cn('mt-2 size-3 shrink-0 rounded-sm', goalColorClasses[shownColor(block)])}
            />
            <div className="min-w-0 flex-1 py-1">
              <h2 className="text-lg leading-snug font-semibold wrap-anywhere">{block.title}</h2>
              <p className="text-sm text-muted-foreground">
                {daySpan(block.date, block.endDate)},{' '}
                {timeRange(block.startMinute, block.durationMin)}
              </p>
              <p className="text-sm text-muted-foreground">
                {kindLabels[block.kind]}
                {block.seriesId && ', repeats'}
              </p>
            </div>
            <div className="flex">
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Edit"
                title="Edit"
                onClick={onEdit}
              >
                <Pencil aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Delete"
                title="Delete"
                aria-expanded={block.seriesId ? deleting : undefined}
                onClick={() => {
                  if (block.seriesId) {
                    setDeleting(!deleting);
                    return;
                  }
                  remove(block, 'day');
                  onClose();
                }}
              >
                <Trash2 aria-hidden />
              </Button>
              <Popover.Close asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Close">
                  <X aria-hidden />
                </Button>
              </Popover.Close>
            </div>
          </div>
          {deleting ? (
            <div role="group" aria-label="Delete" className="flex flex-col gap-1">
              {removals.map(([scope, label]) => (
                <Button
                  key={scope}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    remove(block, scope);
                    onClose();
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          ) : (
            <>
              {goal && (
                <p className="text-sm wrap-anywhere">
                  {goal.title}
                  {milestone && milestone.title !== block.title && ` › ${milestone.title}`}
                </p>
              )}
              {block.notes && (
                <p className="line-clamp-4 text-sm wrap-anywhere whitespace-pre-line">
                  {block.notes}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <StartButton
                  size="sm"
                  // An unchanged day of a repeat has no block of its own yet.
                  sessionOn={
                    block.seriesId && block.occurrenceDate && block.id === block.seriesId
                      ? { occurrence: { seriesId: block.seriesId, date: block.occurrenceDate } }
                      : { timeBlockId: block.id }
                  }
                  onStarted={onClose}
                >
                  Start session
                </StartButton>
                {block.kind === 'TASK' && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={block.milestoneId === null}
                    onClick={() => {
                      toggle(block);
                      onClose();
                    }}
                  >
                    {block.completed ? 'Mark not done' : 'Mark complete'}
                  </Button>
                )}
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
