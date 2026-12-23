'use client';

import { useDraggable } from '@dnd-kit/core';
import { Circle, CircleCheck } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import { byStartTime, formatMinute } from '@/domain/schedule/blocks';
import type { LocalDate } from '@/domain/schedule/calendar';
import { fillOf, kindLabels } from './block-style';
import { dayFormat, fullDayFormat, timeRange } from './format';
import type { GridElements } from './grid-elements';
import { keyOf } from './requests';
import type { Preview, Slot } from './time-grid';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Blocks listed in a day before the rest are counted. */
const listed = 3;

type MonthViewProps = {
  days: LocalDate[];
  month: LocalDate;
  today: LocalDate;
  blocks: Block[];
  preview: Preview | null;
  elements: GridElements;
  onOpen: (block: Block) => void;
  onCreate: (slot: Slot) => void;
  onShowDay: (date: LocalDate) => void;
};

export function MonthView({
  days,
  month,
  today,
  blocks,
  preview,
  elements,
  onOpen,
  onCreate,
  onShowDay,
}: Readonly<MonthViewProps>) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-t-xl">
      <div className="flex min-h-full min-w-[40rem] flex-col pb-24">
        <div aria-hidden className="grid grid-cols-7 border-b">
          {weekdays.map((day) => (
            <span key={day} className="py-2 text-center text-sm text-muted-foreground">
              {day}
            </span>
          ))}
        </div>
        <div className="grid flex-1 auto-rows-fr grid-cols-7">
          {days.map((day) => {
            const found = blocks.filter((block) => block.date === day).sort(byStartTime);
            return (
              <div
                key={day}
                ref={(element) => {
                  elements.setCell(day, element);
                }}
                role="group"
                aria-label={dayFormat.format(day)}
                className={cn(
                  'relative flex min-h-28 min-w-0 flex-col gap-0.5 border-b border-l p-1',
                  preview?.date === day && 'bg-muted',
                )}
              >
                {/* The empty part of the day, behind everything else in it. */}
                <button
                  type="button"
                  aria-label={`Add a block on ${dayFormat.format(day)}`}
                  className="absolute inset-0 cursor-pointer -outline-offset-2"
                  onClick={() => {
                    onCreate({ date: day, startMinute: null, durationMin: null });
                  }}
                />
                <button
                  type="button"
                  aria-label={`Show ${fullDayFormat.format(day)}`}
                  aria-current={day === today ? 'date' : undefined}
                  className={cn(
                    'relative flex size-7 cursor-pointer items-center justify-center self-center rounded-full text-sm hover:bg-muted',
                    day.slice(0, 7) !== month.slice(0, 7) && 'text-muted-foreground',
                    day === today && 'bg-primary text-primary-foreground hover:bg-primary/90',
                  )}
                  onClick={() => {
                    onShowDay(day);
                  }}
                >
                  {Number(day.slice(8))}
                </button>
                {found.slice(0, listed).map((block) => (
                  <Chip key={keyOf(block)} block={block} onOpen={onOpen} />
                ))}
                {preview?.date === day && (
                  <span className="relative truncate rounded border-2 border-dashed border-primary px-1 text-xs">
                    {preview.title}
                  </span>
                )}
                {found.length > listed && (
                  <button
                    type="button"
                    className="relative cursor-pointer self-start rounded px-1 text-xs font-medium hover:bg-muted"
                    onClick={() => {
                      onShowDay(day);
                    }}
                  >
                    +{found.length - listed} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Chip({ block, onOpen }: { block: Block; onOpen: (block: Block) => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `move:${keyOf(block)}`,
    data: { type: 'move', block },
  });
  const Tick = block.completed ? CircleCheck : Circle;

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      aria-label={`${block.title}, ${timeRange(block.startMinute, block.durationMin)}, ${dayFormat.format(block.date)}, ${kindLabels[block.kind]}${block.completed ? ', done' : ''}${block.seriesId ? ', repeats' : ''}`}
      className={cn(
        'relative flex w-full cursor-pointer touch-none items-center gap-1 rounded px-1 text-left text-xs hover:brightness-110',
        fillOf(block),
        isDragging && 'opacity-40',
      )}
      onClick={() => {
        onOpen(block);
      }}
    >
      {block.kind === 'TASK' && <Tick aria-hidden className="size-3 shrink-0" />}
      <span className="truncate font-medium">{block.title}</span>
      {block.startMinute !== null && (
        <>
          {' '}
          <span className="ml-auto shrink-0">{formatMinute(block.startMinute)}</span>
        </>
      )}
    </button>
  );
}
