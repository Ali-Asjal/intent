'use client';

import { Pencil, Trash2, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { dayMinutes } from '@/domain/schedule/layout';
import type { LocalNow } from '@/domain/schedule/outcome';
import { coversDay } from '@/domain/schedule/spans';
import { useGoals } from '../goals/api';
import { goalColorClasses } from '../goals/colors';
import { StartButton } from '../sessions/start-button';
import { useTimeFormat } from '../settings/use-clock';
import { kindLabels, shownColor, type CalendarBlock } from './block-style';
import { useCalendarChanges } from './changes';
import { anchorRect, cardClasses, cardSide } from './card';
import { daySpan } from './format';
import { sessionOnBlock } from './session-on-block';

type BlockDetailsProps = {
  block: CalendarBlock;
  now: LocalNow;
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

/** The next full hour, unless its own time is still to come or the day is too short. */
function laterToday({ startMinute, durationMin }: CalendarBlock, now: LocalNow) {
  if (startMinute === null || durationMin === null || startMinute > now.minute) return {};
  const nextHour = Math.ceil((now.minute + 1) / 60) * 60;
  return { startMinute: Math.min(nextHour, dayMinutes - durationMin), durationMin };
}

/** The small card beside a block: what it is, and the few things done with it most. */
export function BlockDetails({ block, now, anchor, onEdit, onClose }: Readonly<BlockDetailsProps>) {
  const { toggle, remove, move } = useCalendarChanges();
  const { timeRange } = useTimeFormat();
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
              {block.result?.label && (
                <p className="text-sm font-medium">
                  {block.result.state === 'worked' && 'Worked '}
                  {block.result.label}
                </p>
              )}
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
                {/* Only today's plan: work on another day would count towards the wrong one. */}
                {coversDay(block, now.date) && (
                  <StartButton size="sm" sessionOn={sessionOnBlock(block, now)} onStarted={onClose}>
                    Start session
                  </StartButton>
                )}
                {block.result?.state === 'missed' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      move(block, { date: now.date, ...laterToday(block, now) }, 'day');
                      onClose();
                    }}
                  >
                    {block.date === now.date ? 'Move to later today' : 'Move to today'}
                  </Button>
                )}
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
