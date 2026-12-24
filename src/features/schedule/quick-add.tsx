'use client';

import { X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { blockKinds } from '@/domain/schedule/blocks';
import { useTimeFormat } from '../settings/use-clock';
import type { BlockValues } from './block-form';
import { kindLabels } from './block-style';
import { anchorRect, cardClasses, cardSide } from './card';
import { useCalendarChanges } from './changes';
import { ColorPicker } from './color-picker';
import { GoalFields } from './goal-fields';
import { daySpan } from './format';
import type { GridElements } from './grid-elements';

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
  const { add } = useCalendarChanges();
  const { timeRange } = useTimeFormat();
  const clickedAway = useRef(false);
  // Closing moves focus, which looks like leaving the card a second time.
  const closed = useRef(false);
  const { date, endDate, startMinute, durationMin } = draft;
  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          return anchorRect(elements.rectOf({ date, startMinute, durationMin }));
        },
      },
    }),
    [elements, date, startMinute, durationMin],
  );
  // Chosen once, when the card opens.
  const [side] = useState(() => cardSide(anchor.current.getBoundingClientRect()));

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    closed.current = true;
    add(draft);
    onSaved(draft);
    onClose(true);
  }

  function close() {
    if (closed.current) return;
    closed.current = true;
    // Clicking away from something typed keeps it. A task also needs its goal.
    const complete = draft.title.trim() !== '' && (draft.kind !== 'TASK' || draft.goalId !== null);
    if (clickedAway.current && complete) {
      add(draft, { undo: true });
      onSaved(draft);
    }
    onClose(!clickedAway.current);
  }

  return (
    <Popover.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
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
          className={cardClasses}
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
                    // An event has no goal fields here, so don't keep a hidden link.
                    const links = kind === 'EVENT' ? { goalId: null, milestoneId: null } : {};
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
            {draft.kind !== 'EVENT' && (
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
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  closed.current = true;
                  onMore();
                }}
              >
                More options
              </Button>
              <Button type="submit" size="sm">
                Save
              </Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
