'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Dialog } from '@/components/ui/dialog';
import type { Block } from '@/contracts/blocks';
import { formatMinute } from '@/domain/schedule/blocks';
import { goalColorClasses } from '../goals/colors';
import { useBlockChange } from './api';
import { dayFormat } from './format';

function timeOf({ startMinute, durationMin }: Block) {
  if (startMinute === null || durationMin === null) return 'All day';
  return `${formatMinute(startMinute)} – ${formatMinute(startMinute + durationMin)}`;
}

export function BlockItem({ block }: Readonly<{ block: Block }>) {
  const [open, setOpen] = useState(false);
  const change = useBlockChange();

  return (
    <li>
      <button
        type="button"
        className="flex w-full cursor-pointer gap-2 rounded-md border bg-muted p-2 text-left text-sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <span
          aria-hidden
          className={cn(
            'w-1 shrink-0 rounded-full',
            block.color ? goalColorClasses[block.color] : 'bg-primary',
          )}
        />
        <span className="min-w-0">
          <span className="block font-medium wrap-anywhere">{block.title}</span>
          <span className="block text-xs text-muted-foreground">{timeOf(block)}</span>
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen} title={block.title}>
        <div className="flex flex-col gap-3 text-sm">
          <p>
            {dayFormat.format(block.date)}, {timeOf(block)}
            {block.repeating && ' (repeats)'}
          </p>
          {block.notes && <p className="wrap-anywhere whitespace-pre-wrap">{block.notes}</p>}
          {change.error && <p role="alert">{change.error.message}</p>}
          <Button
            variant="outline"
            className="self-end"
            disabled={change.isPending}
            onClick={() => {
              change.mutate(
                {
                  method: 'DELETE',
                  path: `/${block.repeating ? 'series' : 'blocks'}/${block.id}`,
                },
                {
                  onSuccess: () => {
                    setOpen(false);
                  },
                },
              );
            }}
          >
            {block.repeating ? 'Remove every repeat' : 'Remove from calendar'}
          </Button>
        </div>
      </Dialog>
    </li>
  );
}
