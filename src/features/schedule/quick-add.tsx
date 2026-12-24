'use client';

import { X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { blockKinds } from '@/domain/schedule/blocks';
import { useBlockChange } from './api';
import { newBlock, type BlockValues } from './block-form';
import { kindLabels } from './block-style';
import { ColorPicker } from './color-picker';
import { GoalFields } from './goal-fields';
import { daySpan, timeRange } from './format';
import type { GridElements } from './grid-elements';

// The card and the gap beside it.
const cardWidth = 344;
const anchorWidth = 240;

type QuickAddProps = {
  draft: BlockValues;
  elements: GridElements;
  onChange: (draft: BlockValues) => void;
  /** Opens the full form with what has been entered so far. */
  onMore: () => void;
  onSaved: (saved: BlockValues) => void;
  /** `restoreFocus` is false when the visitor has clicked somewhere else. */
  onClose: (restoreFocus: boolean) => void;
};

/** The small card beside a new block: a title, what it is, and Save. */
export function QuickAdd({ draft, elements, onChange, onMore, onSaved, onClose }: QuickAddProps) {
  const change = useBlockChange();
  const clickedAway = useRef(false);
  const { date, endDate, startMinute, durationMin } = draft;
  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const slot = elements.rectOf({ date, startMinute, durationMin });
          // A day view column fills the window, leaving no room beside it. Anchoring to its left
          // part keeps the card next to where the block starts.
          return new DOMRect(slot.x, slot.y, Math.min(slot.width, anchorWidth), slot.height);
        },
      },
    }),
    [elements, date, startMinute, durationMin],
  );
  // Chosen once, when the card opens: beside the block, or below it where neither side has room.
  const [side] = useState<'right' | 'left' | 'bottom'>(() => {
    const slot = anchor.current.getBoundingClientRect();
    if (slot.right + cardWidth < window.innerWidth) return 'right';
    return slot.left > cardWidth ? 'left' : 'bottom';
  });

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    change.mutate(
      { method: 'POST', path: '/blocks', body: newBlock(draft) },
      {
        onSuccess: () => {
          onSaved(draft);
          onClose(true);
        },
      },
    );
  }

  return (
    <Popover.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose(!clickedAway.current);
      }}
    >
      <Popover.Anchor virtualRef={anchor} />
      <Popover.Portal>
        <Popover.Content
          side={side}
          align="start"
          sideOffset={8}
          collisionPadding={16}
          sticky="always"
          aria-label="Quick add"
          onInteractOutside={() => {
            clickedAway.current = true;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
          className="z-50 max-h-(--radix-popover-content-available-height) w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border bg-raised p-3 shadow-2xl"
        >
          <form onSubmit={submit} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Title"
                placeholder="Add title"
                maxLength={120}
                required={draft.kind === 'TASK'}
                readOnly={draft.kind === 'TASK' && draft.milestoneId !== null}
                value={draft.title}
                onChange={(event) => {
                  onChange({ ...draft, title: event.target.value });
                }}
              />
              <Popover.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close" className="size-8">
                  <X aria-hidden />
                </Button>
              </Popover.Close>
            </div>
            <div role="group" aria-label="Type" className={`self-start ${segmentedGroup}`}>
              {blockKinds.map((kind) => (
                <Button
                  key={kind}
                  variant="ghost"
                  size="sm"
                  aria-pressed={draft.kind === kind}
                  className={segmentedItem(draft.kind === kind)}
                  onClick={() => {
                    // The goal fields are only here for tasks, so don't keep a hidden link.
                    const links = kind === 'TASK' ? {} : { goalId: null, milestoneId: null };
                    onChange({ ...draft, ...links, kind });
                  }}
                >
                  {kindLabels[kind]}
                </Button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {daySpan(date, endDate)}, {timeRange(startMinute, durationMin)}
            </p>
            {draft.kind === 'TASK' && (
              <GoalFields
                values={draft}
                onChange={(changes) => {
                  onChange({ ...draft, ...changes });
                }}
              />
            )}
            <ColorPicker
              value={draft.color}
              onChange={(color) => {
                onChange({ ...draft, color });
              }}
            />
            {change.error && (
              <p role="alert" className="text-sm">
                {change.error.message}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={onMore}>
                More options
              </Button>
              <Button type="submit" size="sm" disabled={change.isPending}>
                Save
              </Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
